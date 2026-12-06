'use strict';

const { integer } = require('../services/input');

const { randomUUID, createHash } = require('node:crypto');
const Recording = require('../mongo/LessonRecording');
const { lessonAccess } = require('../services/lessonAccess');
const files = require('../storage/recordings');
const ai = require('../services/lessonAI');
const { httpError: fail } = require('../services/errors');

async function access(req, write = false) {
  const id = Number(req.params.lessonId);

  if (!integer(req.params.lessonId) || id < 1) throw fail('Invalid lesson ID');

  const lesson = await lessonAccess(req.user, id);

  if (write && req.user.role !== 'tutor')
    throw fail('Only the lesson tutor can manage recordings', 403);

  return lesson;
}

function dto(record) {
  if (!record) return null;

  return {
    sessionId: record.sessionId,
    status: record.status,
    locale: record.locale,
    speechLanguage: record.speechLanguage || 'auto',
    qualityWarnings: record.qualityWarnings || [],
    incomplete: record.incomplete,
    error: record.error || null,
    stage: record.stage || null,
    providerStatus: record.providerStatus || null,
    progress: {
      transcribed: record.chunks.filter((chunk) => chunk.segments !== undefined).length,
      total: record.chunks.length,
    },
    audioExpired: record.audioExpired || record.expiresAt <= new Date(),
    expiresAt: record.expiresAt,
    createdAt: record.createdAt,
    chunks: record.chunks.map((chunk) => ({
      index: chunk.index,
      offset: chunk.offset,
      duration: chunk.duration,
    })),
    segments: record.segments,
    summary: record.status === 'ready' ? record.summary : null,
  };
}

exports.get = async (req, res, next) => {
  try {
    const lesson = await access(req);
    let configured = true;

    try {
      ai.configuration();
    } catch {
      configured = false;
    }

    res.set('Cache-Control', 'no-store').json({
      configured,
      recording: dto(await Recording.findOne({ lessonId: lesson.id })),
    });
  } catch (e) {
    next(e);
  }
};

exports.start = async (req, res, next) => {
  try {
    const lesson = await access(req, true);

    if (lesson.status !== 'planned') throw fail('Lesson is not active', 409);

    try {
      ai.configuration();
    } catch {
      throw fail('AI providers are not configured', 503);
    }

    if (!['ru', 'en', 'be'].includes(req.body.locale)) throw fail('Invalid summary locale');

    const speechLanguage = req.body.speechLanguage ?? 'auto';

    if (!['auto', 'ru', 'en', 'be'].includes(speechLanguage)) throw fail('Invalid speech language');

    if (await Recording.exists({ lessonId: lesson.id }))
      throw fail('Recording already exists; delete it before starting again', 409);

    const record = await Recording.create({
      lessonId: lesson.id,
      ownerId: req.user.id,
      sessionId: randomUUID(),
      locale: req.body.locale,
      speechLanguage,
      heartbeatAt: new Date(),
      expiresAt: new Date(Date.now() + 30 * 86400000),
      models: {
        transcription: ai.configuration().stt,
        summary: ai.configuration().summary,
      },
    });

    res.status(201).json(dto(record));
  } catch (e) {
    if (e.code === 11000) e = fail('Recording already exists', 409);

    next(e);
  }
};

async function current(req) {
  const lesson = await access(req, true);

  if (typeof req.query.sessionId !== 'string' || !/^[-a-f0-9]{36}$/.test(req.query.sessionId))
    throw fail('Invalid recording session');

  const record = await Recording.findOne({
    lessonId: lesson.id,
    sessionId: req.query.sessionId,
  });

  if (!record) throw fail('Recording not found', 404);

  return record;
}

exports.heartbeat = async (req, res, next) => {
  try {
    const record = await current(req);
    const result = await Recording.updateOne(
      { _id: record._id, status: 'recording' },
      { $set: { heartbeatAt: new Date() } }
    );

    if (!result.matchedCount) throw fail('Recording is not active', 409);

    res.status(204).end();
  } catch (e) {
    next(e);
  }
};

exports.chunk = async (req, res, next) => {
  try {
    const record = await current(req);
    const index = Number(req.params.index);
    const offset = Number(req.query.offset);
    const duration = Number(req.query.duration);

    if (record.status !== 'recording') throw fail('Recording is not active', 409);

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= 320 ||
      !Number.isFinite(offset) ||
      offset < 0 ||
      offset >= 14400 ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > 120 ||
      offset + duration > 14402
    )
      throw fail('Invalid chunk metadata');

    const bytes = req.body;

    if (!Buffer.isBuffer(bytes) || bytes.length < 12) throw fail('Empty audio');

    const format = files.format(bytes, req.headers['content-type']);
    const digest = createHash('sha256').update(bytes).digest('hex');
    const existing = record.chunks.find((chunk) => chunk.index === index);

    if (existing) {
      if (
        existing.digest !== digest ||
        existing.offset !== offset ||
        existing.duration !== duration
      )
        throw fail('Chunk conflicts with existing audio', 409);

      return res.status(204).end();
    }

    const key = `${record._id}-${index}-${digest}.${format}`;

    await files.put(key, bytes);

    const result = await Recording.updateOne(
      { _id: record._id, status: 'recording', 'chunks.index': { $ne: index } },
      {
        $push: {
          chunks: {
            index,
            key,
            digest,
            format,
            offset,
            duration,
            size: bytes.length,
          },
        },
        $set: { heartbeatAt: new Date() },
      }
    );

    if (!result.matchedCount) throw fail('Recording changed; retry upload', 409);

    res.status(204).end();
  } catch (e) {
    next(e);
  }
};

exports.finish = async (req, res, next) => {
  try {
    const record = await current(req);
    const expected = Number(req.body.expectedChunks);

    if (!Number.isInteger(expected) || expected < 0 || expected > 320)
      throw fail('Invalid chunk count');

    if (!['recording', 'interrupted'].includes(record.status)) return res.json(dto(record));

    const chunks = [...record.chunks].sort((a, b) => a.index - b.index);
    const incomplete =
      record.incomplete ||
      req.body.incomplete === true ||
      chunks.length !== expected ||
      chunks.some(
        (chunk, index) =>
          chunk.index !== index ||
          (index === 0 && chunk.offset > 2) ||
          (index > 0 &&
            Math.abs(chunk.offset - (chunks[index - 1].offset + chunks[index - 1].duration)) > 2)
      );
    const updated = await Recording.findOneAndUpdate(
      { _id: record._id, status: record.status },
      { $set: { status: 'queued', expectedChunks: expected, incomplete } },
      { returnDocument: 'after' }
    );

    if (!updated) throw fail('Recording changed', 409);

    res.json(dto(updated));
  } catch (e) {
    next(e);
  }
};

exports.retry = async (req, res, next) => {
  try {
    const record = await current(req);

    if (!['failed', 'needs_review'].includes(record.status))
      throw fail('Recording cannot be retried', 409);

    const speechLanguage = req.body.speechLanguage ?? record.speechLanguage ?? 'auto';

    if (!['auto', 'ru', 'en', 'be'].includes(speechLanguage)) throw fail('Invalid speech language');

    const changed = speechLanguage !== (record.speechLanguage || 'auto');

    if (changed && (record.audioExpired || record.expiresAt <= new Date()))
      throw fail('Audio retention period ended', 410);

    ai.configuration();

    const update = {
      $set: {
        status: 'queued',
        error: null,
        summary: null,
        qualityWarnings: [],
        speechLanguage,
      },
    };

    if (changed) {
      update.$unset = {
        'chunks.$[].segments': '',
        'chunks.$[].detectedLanguage': '',
      };
      update.$set['chunks.$[].qualityWarnings'] = [];
      update.$set.segments = [];
    }

    const result = await Recording.updateOne({ _id: record._id, status: record.status }, update);

    if (!result.matchedCount) throw fail('Recording changed', 409);

    res.status(204).end();
  } catch (e) {
    next(e);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const lesson = await access(req, true);
    const record = await Recording.findOne({ lessonId: lesson.id });

    if (record) await require('../services/recordingWorker').remove(record);

    res.status(204).end();
  } catch (e) {
    next(e);
  }
};

exports.audio = async (req, res, next) => {
  try {
    const lesson = await access(req);
    const record = await Recording.findOne({ lessonId: lesson.id });
    const index = Number(req.params.index);
    const chunk = record?.chunks.find((chunk) => chunk.index === index);

    if (!chunk) throw fail('Audio not found', 404);

    if (record.audioExpired || record.expiresAt <= new Date())
      throw fail('Audio retention period ended', 410);

    res.set({
      'Cache-Control': 'no-store',
      'Content-Type': `audio/${chunk.format}`,
      'Content-Disposition': `attachment; filename="lesson-${lesson.id}-${index}.${chunk.format}"`,
    });
    res.send(await files.read(chunk.key));
  } catch (e) {
    next(e);
  }
};

module.exports.dto = dto;
