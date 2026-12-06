'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'qa-regression-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'qa-regression-refresh-secret-at-least-32-characters';

process.env.GROQ_API_KEY = 'qa-regression-provider-is-stubbed';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const db = require('../models');
const mongo = require('../config/mongo');
const app = require('../app');
const Recording = require('../mongo/LessonRecording');
const { integer, timestamp } = require('../services/input');

test('QA input boundaries: SQL integer and real ISO calendar timestamps', () => {
  for (const value of ['2147483648', 2147483648, true, '1e3', '-1', '1abc'])
    assert.equal(integer(value), false, String(value));

  assert.equal(integer(2147483647), true);

  for (const value of [
    '2027-02-30T10:00:00.000Z',
    '1900-02-29T10:00:00Z',
    '2026-04-31T12:00:00+03:00',
    '2026-12-10T24:00:00Z',
  ])
    assert.equal(timestamp(value), false, value);

  for (const value of [
    '2028-02-29T10:00:00Z',
    '2000-02-29T10:00:00.000Z',
    '2026-12-10T12:30:00+03:00',
  ])
    assert.equal(timestamp(value), true, value);
});

test(
  'QA regression: privacy, registration, identity, booking, deletion, pagination and AI review',
  { timeout: 90000 },
  async (t) => {
    assert.match(process.env.DATABASE_URL || '', /test|stage/);
    assert.match(process.env.MONGO_URI || '', /test|stage/);
    await mongo.connect();

    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-qa-regression-'));

    process.env.UPLOAD_DIR = directory;

    const server = app.listen(0, '127.0.0.1');

    await new Promise((resolve) => server.once('listening', resolve));

    const base = `http://127.0.0.1:${server.address().port}/api`;
    const tag = `qa-${Date.now()}`;
    const userIds = [];
    const lessonIds = [];

    async function account(role, name) {
      const user = await db.User.create({
        role,
        name,
        email: `${tag}-${name}@example.com`,
      });

      userIds.push(user.id);

      const profile =
        role === 'tutor'
          ? await db.Tutor.create({ userId: user.id, name })
          : role === 'student'
            ? await db.Student.create({ userId: user.id, name })
            : null;

      if (role === 'tutor') await profile.setSubjects([1]);

      return {
        user,
        profile,
        session: await require('./helpers/session').loginSession(user.id),
      };
    }

    async function call(url, who, method = 'GET', body, expected = 200) {
      const response = await fetch(base + url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(who ? { Authorization: `Bearer ${who.session.accessToken}` } : {}),
        },
        body: method === 'GET' ? undefined : JSON.stringify(body || {}),
      });
      const data = response.status === 204 ? null : await response.json();

      assert.equal(response.status, expected, `${method} ${url}: ${JSON.stringify(data)}`);

      return data;
    }

    let teacher;
    let a;
    let b;
    let parent;
    let admin;
    const future = new Date(Date.now() + 86400000).toISOString();

    async function lesson(students, subjectId = 1, topic = 'QA lesson', scheduledAt = future) {
      const row = await db.Lesson.create({
        tutorId: teacher.profile.id,
        subjectId,
        topic,
        scheduledAt,
      });

      lessonIds.push(row.id);
      await row.setStudents(students);

      return row;
    }

    try {
      teacher = await account('tutor', 'teacher');
      a = await account('student', 'a');
      b = await account('student', 'b');
      parent = await account('parent', 'parent');
      admin = await account('admin', 'admin');
      await a.profile.addParent(parent.user.id);

      const group = await lesson([a.profile.id, b.profile.id]);

      await t.test(
        '001: shared materials keep their content accessible but hide unrelated lesson metadata',
        async () => {
          const privateLesson = await lesson([b.profile.id], 1, 'Private topic B');
          const material = await call(
            '/materials',
            teacher,
            'POST',
            {
              tutorId: teacher.profile.id,
              title: 'Shared',
              type: 'link',
              fileUrl: 'https://example.com/notes',
              lessonIds: [group.id, privateLesson.id],
            },
            201
          );

          for (const who of [a, parent]) {
            await call(`/lessons/${privateLesson.id}`, who, 'GET', undefined, 403);
            await call(`/materials?lessonId=${privateLesson.id}`, who, 'GET', undefined, 403);

            for (const data of [
              await call(`/materials/${material.id}`, who),
              (await call('/materials', who)).find((item) => item.id === material.id),
            ])
              assert.deepEqual(
                data.lessons.map((row) => row.id),
                [group.id]
              );
          }

          assert.equal((await call(`/materials/${material.id}`, teacher)).lessons.length, 2);
          assert.equal((await call(`/materials/${material.id}`, admin)).lessons.length, 2);
        }
      );
      await t.test(
        '002: 2000-character goals register, persist and edit; oversized goals roll back',
        async () => {
          const registered = await call(
            '/auth/register',
            null,
            'POST',
            {
              name: 'Long goal',
              role: 'student',
              email: `${tag}-goal@example.com`,
              password: 'password123',
              goal: 'я'.repeat(2000),
            },
            201
          );

          userIds.push(registered.user.id);

          const who = { session: registered };

          assert.equal((await call('/profile', who)).student.goal.length, 2000);
          await call('/profile', who, 'PATCH', {
            profile: { goal: 'б'.repeat(2000) },
          });
          await call('/profile', who, 'PATCH', { profile: { goal: 'б'.repeat(2001) } }, 400);
          assert.equal((await call('/profile', who)).student.goal, 'б'.repeat(2000));
          await assert.rejects(
            require('../migrations/20261206000013-profile-onboarding').down(
              db.sequelize.getQueryInterface(),
              db.Sequelize
            ),
            /Shorten long student goals/
          );
          assert.equal((await call('/profile', who)).student.goal.length, 2000);
          await call(
            '/auth/register',
            null,
            'POST',
            {
              name: 'Too long',
              role: 'student',
              email: `${tag}-oversize@example.com`,
              password: 'password123',
              goal: 'a'.repeat(2001),
            },
            400
          );
          assert.equal(
            await db.User.count({
              where: { email: `${tag}-oversize@example.com` },
            }),
            0
          );
        }
      );
      await t.test(
        '003: legacy identity changes synchronize account/profile and roll back invalid relations',
        async () => {
          for (const [resource, who] of [
            ['tutors', teacher],
            ['students', a],
          ]) {
            await call(`/${resource}/${who.profile.id}`, who, 'PUT', {
              name: '  Renamed  ',
            });

            const profile = await call('/profile', who);

            assert.equal(profile.user.name, 'Renamed');
            assert.equal((profile.tutor || profile.student).name, 'Renamed');
          }

          await call(
            `/tutors/${teacher.profile.id}`,
            teacher,
            'PUT',
            { name: 'Rollback', subjectIds: [2147483647] },
            400
          );
          assert.equal((await call('/profile', teacher)).user.name, 'Renamed');
          await call(`/tutors/${teacher.profile.id}`, teacher, 'PUT', {
            photoUrl: 'https://example.com/photo.png',
          });
          assert.equal(
            (await call('/profile', teacher)).user.avatarUrl,
            'https://example.com/photo.png'
          );
        }
      );
      await t.test(
        '004: local tutor registration requires subjects/city, Google tutor stays hidden until completion',
        async () => {
          const draft = {
            role: 'tutor',
            name: 'No subjects',
            email: `${tag}-no-subjects@example.com`,
            password: 'password123',
            city: 'Минск',
          };

          for (const subjectIds of [undefined, []])
            await call('/auth/register', null, 'POST', { ...draft, subjectIds }, 400);

          await call('/auth/register', null, 'POST', { ...draft, subjectIds: [2147483647] }, 400);
          await call('/auth/register', null, 'POST', { ...draft, subjectIds: [1], city: ' ' }, 400);
          assert.equal(await db.User.count({ where: { email: draft.email } }), 0);

          const user = await require('../controllers/authController').createAccount(
            {
              role: 'tutor',
              name: 'Google draft',
              email: `${tag}-google@example.com`,
            },
            tag
          );

          userIds.push(user.id);

          const profile = await db.Tutor.findOne({
            where: { userId: user.id },
          });

          assert.equal(profile.isActive, false);
          assert.equal(profile.onboardingRequired, true);
          await call(`/tutors/${profile.id}`, null, 'GET', undefined, 404);

          const who = {
            session: await require('./helpers/session').loginSession(user.id),
          };

          await call('/profile', who, 'PATCH', { locale: 'be' });
          await call(`/tutors/${profile.id}`, who, 'PUT', { isActive: true }, 400);
          await call('/profile', who, 'PATCH', {
            profile: { city: 'Минск', subjectIds: [1] },
          });
          await profile.reload();
          assert.equal(profile.onboardingRequired, false);
          assert.equal(profile.isActive, true);
          assert.equal((await call(`/tutors/${profile.id}`, null)).id, profile.id);
        }
      );
      await t.test(
        '005: accepting an old requested time is rejected atomically; future acceptance remains idempotent',
        async () => {
          const booking = await call(
            '/bookings',
            a,
            'POST',
            {
              tutorId: teacher.profile.id,
              studentId: a.profile.id,
              subjectId: 1,
              requestedAt: future,
            },
            201
          );
          const count = await db.Lesson.count();

          await call(
            `/bookings/${booking.id}/status`,
            teacher,
            'PATCH',
            {
              status: 'accepted',
              topic: 'Past',
              scheduledAt: '2000-01-01T10:00:00Z',
            },
            400
          );
          assert.equal((await db.Booking.findByPk(booking.id)).status, 'pending');
          assert.equal(await db.Lesson.count(), count);

          const accepted = await call(`/bookings/${booking.id}/status`, teacher, 'PATCH', {
            status: 'accepted',
            topic: 'Future',
            scheduledAt: future,
          });

          lessonIds.push(accepted.lessonId);
          assert.equal(
            (
              await call(`/bookings/${booking.id}/status`, teacher, 'PATCH', {
                status: 'accepted',
              })
            ).lessonId,
            accepted.lessonId
          );
        }
      );
      await t.test(
        '006/007: impossible dates, oversized SQL IDs/arrays and durations return 400 without changes',
        async () => {
          for (const scheduledAt of ['2027-02-30T10:00:00.000Z', '2026-04-31T10:00:00Z'])
            await call(`/lessons/${group.id}`, teacher, 'PUT', { scheduledAt }, 400);

          for (const durationMinutes of [2147483648, 1441, null])
            await call(`/lessons/${group.id}`, teacher, 'PUT', { durationMinutes }, 400);

          await call('/lessons/2147483648', teacher, 'GET', undefined, 400);
          await call(`/lessons/${group.id}`, teacher, 'PUT', { studentIds: [2147483648] }, 400);
          await call('/admin/users/2147483648', admin, 'PATCH', { name: 'Bad id' }, 400);
          await group.reload();
          assert.equal(group.scheduledAt.toISOString(), future);
          assert.equal(group.durationMinutes, 60);
        }
      );
      await t.test(
        '008: deleting an enrolled student is a conflict, preserving individual/group history',
        async () => {
          const individual = await lesson([b.profile.id]);

          await call(`/students/${b.profile.id}`, admin, 'DELETE', undefined, 409);
          assert(await db.Student.findByPk(b.profile.id));
          assert.equal(await individual.countStudents(), 1);
          assert.equal(await group.countStudents(), 2);

          const unused = await account('student', 'unused');

          await call(`/students/${unused.profile.id}`, admin, 'DELETE', undefined, 204);
        }
      );
      await t.test(
        '009: subject filtering precedes pagination, including null subjects and multiple pages',
        async () => {
          const rows = await db.Lesson.bulkCreate(
            Array.from({ length: 101 }, (_, index) => ({
              tutorId: teacher.profile.id,
              subjectId: 2,
              topic: `Other ${index}`,
              scheduledAt: new Date(Date.now() + 3600000 + index * 1000),
            }))
          );

          lessonIds.push(...rows.map((row) => row.id));

          const compatible = await lesson(
            [a.profile.id],
            1,
            'Beyond 100',
            new Date(Date.now() + 172800000).toISOString()
          );
          const page = await call(
            `/lessons?tutorId=${teacher.profile.id}&subjectId=1&status=planned&limit=100`,
            teacher
          );

          assert(page.items.some((row) => row.id === compatible.id));
          assert(page.items.every((row) => row.subject.id === 1));

          const first = await call(`/lessons?subjectId=2&limit=100&offset=0`, teacher);
          const second = await call(`/lessons?subjectId=2&limit=100&offset=100`, teacher);

          assert.equal(first.total, 101);
          assert.equal(second.items.length, 1);
          assert(!first.items.some((row) => row.id === second.items[0].id));

          const none = await lesson([a.profile.id], null);

          assert.deepEqual(
            (await call('/lessons?withoutSubject=true', teacher)).items.map((row) => row.id),
            [none.id]
          );
          await call('/lessons?withoutSubject=true&subjectId=1', teacher, 'GET', undefined, 400);
        }
      );
      await t.test(
        '010: uncertain/unsupported speech and empty summaries require review; language retry re-transcribes',
        async () => {
          const worker = require('../services/recordingWorker');
          const storage = require('../storage/recordings');
          const bytes = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(20)]);
          const record = await call(
            `/lessons/${group.id}/assistant`,
            teacher,
            'POST',
            { locale: 'be' },
            201
          );
          const key = `${(await Recording.findOne({ lessonId: group.id }))._id}-0-${'a'.repeat(64)}.webm`;

          await storage.put(key, bytes);
          await Recording.updateOne(
            { lessonId: group.id },
            {
              $set: {
                status: 'queued',
                chunks: [
                  {
                    index: 0,
                    key,
                    format: 'webm',
                    offset: 0,
                    duration: 10,
                    size: bytes.length,
                  },
                ],
              },
            }
          );

          let summaries = 0;
          let transcriptions = 0;
          const client = {
            transcribe: async (_bytes, options) => {
              transcriptions++;

              return {
                segments: [
                  {
                    start: 0,
                    end: 1,
                    text: options.language === 'en' ? 'Fractions' : 'Są namy',
                    uncertain: options.language !== 'en',
                  },
                ],
                qualityWarnings: options.language === 'en' ? [] : ['unsupported_language'],
                detectedLanguage: options.language === 'en' ? 'en' : 'polish',
              };
            },
            summarize: async () => {
              summaries++;

              return {
                summary: {
                  topics: [{ text: 'Fractions', segmentIds: [0] }],
                  explanations: [],
                  tasks: [],
                  questions: [],
                  agreements: [],
                  homework: [],
                },
              };
            },
          };

          await worker.tick(client);

          let read = (await call(`/lessons/${group.id}/assistant`, parent)).recording;

          assert.equal(read.status, 'needs_review');
          assert.equal(read.summary, null);
          assert.equal(summaries, 0);
          assert.equal(read.chunks.length, 1);
          assert.equal(read.segments.length, 1);
          await call(
            `/lessons/${group.id}/assistant/retry?sessionId=${record.sessionId}`,
            teacher,
            'POST',
            { speechLanguage: 'en' },
            204
          );
          await worker.tick(client);
          read = (await call(`/lessons/${group.id}/assistant`, parent)).recording;
          assert.equal(read.status, 'ready');
          assert.equal(transcriptions, 2);
          assert.equal(read.summary.topics[0].text, 'Fractions');
          await Recording.updateOne({ lessonId: group.id }, { $set: { status: 'queued' } });
          await worker.tick({
            ...client,
            summarize: async () => ({
              summary: {
                topics: [],
                explanations: [],
                tasks: [],
                questions: [],
                agreements: [],
                homework: [],
              },
            }),
          });
          read = (await call(`/lessons/${group.id}/assistant`, a)).recording;
          assert.equal(read.status, 'needs_review');
          assert.equal(read.error, 'AI_SUMMARY_EMPTY');
          assert.equal(read.summary, null);
          await Recording.updateOne(
            { lessonId: group.id },
            {
              $set: {
                status: 'ready',
                summary: {
                  topics: [],
                  explanations: [],
                  tasks: [],
                  questions: [],
                  agreements: [],
                  homework: [],
                },
              },
            }
          );
          await worker.maintain();
          assert.equal((await Recording.findOne({ lessonId: group.id })).status, 'needs_review');
          await Recording.updateOne(
            { lessonId: group.id },
            { $set: { expiresAt: new Date(Date.now() - 1000) } }
          );
          await call(
            `/lessons/${group.id}/assistant/retry?sessionId=${record.sessionId}`,
            teacher,
            'POST',
            { speechLanguage: 'ru' },
            410
          );
        }
      );
    } finally {
      await Recording.deleteMany({ lessonId: lessonIds });
      await db.Material.destroy({
        where: { tutorId: teacher?.profile.id || -1 },
      });
      await db.Lesson.destroy({ where: { id: lessonIds } });
      await db.User.destroy({ where: { id: userIds } });
      await new Promise((resolve) => server.close(resolve));
      await mongo.close();
      await db.sequelize.close();
      await fs.rm(directory, { recursive: true, force: true });
    }
  }
);
