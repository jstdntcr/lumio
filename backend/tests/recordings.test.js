'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'recordings-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'recordings-refresh-secret-at-least-32-characters';

process.env.GROQ_API_KEY = 'test-groq-key';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const db = require('../models');
const mongo = require('../config/mongo');
const Recording = require('../mongo/LessonRecording');
const app = require('../app');
const worker = require('../services/recordingWorker');
const storage = require('../storage/recordings');
const audio = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(32)]);

test(
  'Recordings: group/parent ACL, idempotent chunks, persistent jobs, retry, interruption, retention and deletion',
  { timeout: 60000 },
  async () => {
    assert.match(process.env.DATABASE_URL || '', /test|stage/);
    await mongo.connect();

    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-recordings-'));

    process.env.UPLOAD_DIR = directory;

    const server = app.listen(0, '127.0.0.1');

    await new Promise((resolve) => server.once('listening', resolve));

    const base = `http://127.0.0.1:${server.address().port}/api`;
    const users = [];
    const lessons = [];

    async function account(role) {
      const user = await db.User.create({
        role,
        name: role,
        email: `recording-${role}-${Math.random()}@example.com`,
      });

      users.push(user.id);

      return {
        user,
        token: (await require('./helpers/session').loginSession(user.id)).accessToken,
      };
    }

    async function call(url, account, method = 'GET', body, status = 200, raw = false) {
      const response = await fetch(base + url, {
        method,
        headers: {
          Authorization: `Bearer ${account.token}`,
          'Content-Type': raw ? 'audio/webm' : 'application/json',
        },
        body: method === 'GET' ? undefined : raw ? body : JSON.stringify(body || {}),
      });

      assert.equal(response.status, status, await response.clone().text());

      return response;
    }

    try {
      const tutor = await account('tutor');
      const a = await account('student');
      const b = await account('student');
      const parent = await account('parent');
      const foreign = await account('tutor');
      const admin = await account('admin');
      const teacher = await db.Tutor.create({
        userId: tutor.user.id,
        name: 'Teacher',
      });
      const sa = await db.Student.create({ userId: a.user.id, name: 'A' });
      const sb = await db.Student.create({ userId: b.user.id, name: 'B' });

      await sa.setParents([parent.user.id]);

      const lesson = await db.Lesson.create({
        tutorId: teacher.id,
        topic: 'Recording test',
        scheduledAt: new Date(),
      });

      lessons.push(lesson.id);
      await lesson.setStudents([sa.id, sb.id]);

      const endpoint = `/lessons/${lesson.id}/assistant`;

      for (const user of [a, parent, foreign, admin])
        await call(endpoint, user, 'POST', { locale: 'ru' }, 403);

      await call(endpoint, foreign, 'GET', undefined, 403);
      await call(endpoint, tutor, 'POST', { locale: 'by' }, 400);

      let record = await (await call(endpoint, tutor, 'POST', { locale: 'be' }, 201)).json();
      const sessionId = record.sessionId;
      const chunkUrl = (index, offset = 0) =>
        `${endpoint}/chunks/${index}?sessionId=${sessionId}&offset=${offset}&duration=45`;

      await call(endpoint, tutor, 'POST', { locale: 'ru' }, 409);
      await call(chunkUrl(0), a, 'PUT', audio, 403, true);
      await call(chunkUrl(0), tutor, 'PUT', Buffer.alloc(30), 400, true);
      await call(chunkUrl(0), tutor, 'PUT', audio, 204, true);
      await call(chunkUrl(0), tutor, 'PUT', audio, 204, true);
      await call(
        chunkUrl(0),
        tutor,
        'PUT',
        Buffer.concat([audio, Buffer.from('different')]),
        409,
        true
      );
      await call(chunkUrl(1, 45), tutor, 'PUT', audio, 204, true);

      for (const user of [tutor, a, b, parent, admin]) {
        const data = await (await call(endpoint, user)).json();

        assert.equal(data.recording.status, 'recording');
        assert.equal(data.recording.chunks.length, 2);
        assert(!JSON.stringify(data).includes('digest'));
        assert(!JSON.stringify(data).includes('storageKey'));
        assert.deepEqual(
          Buffer.from(await (await call(endpoint + '/audio/0', user)).arrayBuffer()),
          audio
        );
      }

      await call(endpoint + '/audio/0', foreign, 'GET', undefined, 403);
      await call(`${endpoint}/finish?sessionId=${sessionId}`, tutor, 'POST', {
        expectedChunks: 2,
      });

      const calls = { transcribe: 0, summary: 0 };
      let fail = true;
      let blockChunk = true;
      const client = {
        transcribe: async (bytes, options) => {
          assert.deepEqual(bytes, audio);
          calls.transcribe++;

          if (options.offset === 45 && blockChunk)
            throw Object.assign(Error('AI_NETWORK_ACCESS_DENIED'), {
              code: 'AI_NETWORK_ACCESS_DENIED',
              providerStatus: 403,
            });

          return {
            segments: [
              {
                start: options.offset,
                end: options.offset + 2,
                text: 'Дробі',
                speaker: null,
                uncertain: false,
              },
            ],
            cost: 0,
          };
        },
        summarize: async (segments, locale) => {
          calls.summary++;
          assert.equal(locale, 'be');

          if (fail) throw Object.assign(Error('limited'), { code: 'AI_RATE_LIMIT' });

          return {
            summary: {
              topics: [{ text: 'Дробі', segmentIds: [0] }],
              explanations: [],
              tasks: [],
              questions: [],
              agreements: [],
              homework: [],
            },
            cost: 0,
          };
        },
      };

      await worker.tick(client);
      record = await Recording.findOne({ lessonId: lesson.id });
      assert.equal(record.status, 'failed');
      assert.equal(record.error, 'AI_NETWORK_ACCESS_DENIED');
      assert.equal(record.providerStatus, 403);
      assert.equal(record.stage, 'transcription');
      assert.equal(record.segments.length, 1);
      assert.equal(calls.summary, 0);

      const partial = (await (await call(endpoint, parent)).json()).recording;

      assert.deepEqual(partial.progress, { transcribed: 1, total: 2 });
      assert.equal(partial.segments.length, 1);
      assert.equal(partial.summary, null);
      assert.equal(partial.chunks.length, 2);
      blockChunk = false;
      await call(`${endpoint}/retry?sessionId=${sessionId}`, tutor, 'POST', {}, 204);
      await worker.tick(client);
      record = await Recording.findOne({ lessonId: lesson.id });
      assert.equal(record.status, 'failed');
      assert.equal(record.error, 'AI_RATE_LIMIT');
      assert.equal(record.stage, 'summary');
      assert.equal(record.providerStatus, null);
      assert.equal(record.summary, null);
      assert.equal(record.segments.length, 2);
      assert.equal(calls.transcribe, 3);
      fail = false;
      await call(`${endpoint}/retry?sessionId=${sessionId}`, tutor, 'POST', {}, 204);
      await worker.tick(client);
      record = await Recording.findById(record._id);
      assert.equal(record.status, 'ready');
      assert.equal(record.incomplete, false);
      assert.equal(calls.transcribe, 3, 'Retry reuses persisted transcription');
      assert.equal(calls.summary, 2);
      await Recording.updateOne(
        { _id: record._id },
        { $set: { expiresAt: new Date(Date.now() - 1000) } }
      );
      await call(endpoint + '/audio/0', parent, 'GET', undefined, 410);
      await worker.maintain();
      assert.equal((await Recording.findById(record._id)).audioExpired, true);
      await assert.rejects(storage.read(record.chunks[0].key), {
        code: 'ENOENT',
      });
      assert.equal(
        (await (await call(endpoint, parent)).json()).recording.summary.topics.length,
        1
      );
      await call(endpoint, a, 'DELETE', {}, 403);
      await call(endpoint, tutor, 'DELETE', {}, 204);
      record = await (await call(endpoint, tutor, 'POST', { locale: 'ru' }, 201)).json();
      await Recording.updateOne(
        { lessonId: lesson.id },
        { $set: { heartbeatAt: new Date(Date.now() - 200000) } }
      );
      await worker.maintain();
      assert.equal((await Recording.findOne({ lessonId: lesson.id })).status, 'interrupted');
      await call(`${endpoint}/finish?sessionId=${record.sessionId}`, tutor, 'POST', {
        expectedChunks: 0,
        incomplete: true,
      });
      await worker.tick(client);
      record = await Recording.findOne({ lessonId: lesson.id });
      assert.equal(record.status, 'empty');
      assert.equal(record.incomplete, true);
      assert.equal(calls.summary, 2);
      await call(endpoint, tutor, 'DELETE', {}, 204);
      record = await (await call(endpoint, tutor, 'POST', { locale: 'ru' }, 201)).json();
      await call(
        `${endpoint}/chunks/0?sessionId=${record.sessionId}&offset=0&duration=45`,
        tutor,
        'PUT',
        audio,
        204,
        true
      );
      await lesson.destroy();
      await worker.maintain();
      assert.equal(await Recording.countDocuments({ lessonId: lesson.id }), 0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await Recording.deleteMany({ lessonId: lessons });
      await db.Lesson.destroy({ where: { id: lessons } });
      await db.User.destroy({ where: { id: users } });
      await mongo.close();
      await db.sequelize.close();
      await fs.rm(directory, { recursive: true, force: true });
    }
  }
);
