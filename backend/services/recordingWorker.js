'use strict';

const { randomUUID } = require('node:crypto');
const Recording = require('../mongo/LessonRecording');
const files = require('../storage/recordings');
const { Lesson } = require('../models');
const { createClient } = require('./lessonAI');
let running = false;
let maintainedAt = 0;

async function remove(record) {
  await Recording.deleteOne({ _id: record._id, sessionId: record.sessionId });

  for (const chunk of record.chunks) await files.remove(chunk.key);
}

async function maintain() {
  const now = new Date();

  await Recording.updateMany(
    {
      status: 'ready',
      'segments.0': { $exists: true },
      ...Object.fromEntries(
        ['topics', 'explanations', 'tasks', 'questions', 'agreements', 'homework'].map((field) => [
          `summary.${field}.0`,
          { $exists: false },
        ])
      ),
    },
    {
      $set: {
        status: 'needs_review',
        error: 'AI_SUMMARY_EMPTY',
        summary: null,
        qualityWarnings: ['empty_summary'],
      },
    }
  );
  await Recording.updateMany(
    {
      status: 'recording',
      heartbeatAt: { $lt: new Date(Date.now() - 150000) },
    },
    { $set: { status: 'interrupted', incomplete: true } }
  );
  await Recording.updateMany(
    { status: 'processing', leaseUntil: { $lt: now } },
    { $set: { status: 'queued' } }
  );

  for (const record of await Recording.find({
    audioExpired: false,
    expiresAt: { $lte: now },
  })) {
    for (const chunk of record.chunks) await files.remove(chunk.key);

    await Recording.updateOne({ _id: record._id }, { $set: { audioExpired: true } });
  }
  // SQL deletion is authoritative, also handles a crash between SQL deletion and document cleanup.
  const referenced = new Set();

  for (const record of await Recording.find({}).select('lessonId sessionId chunks')) {
    if (!(await Lesson.findByPk(record.lessonId, { attributes: ['id'] }))) await remove(record);
    else for (const chunk of record.chunks) referenced.add(chunk.key);
  }

  await files.prune(referenced);
}

async function tick(client = createClient()) {
  if (running) return;

  running = true;

  try {
    if (Date.now() - maintainedAt > 60000) {
      await maintain();
      maintainedAt = Date.now();
    }

    const leaseToken = randomUUID();
    const record = await Recording.findOneAndUpdate(
      { status: 'queued' },
      {
        $set: {
          status: 'processing',
          stage: 'transcription',
          leaseToken,
          leaseUntil: new Date(Date.now() + 120000),
          error: null,
          providerStatus: null,
        },
      },
      { returnDocument: 'after', sort: { createdAt: 1 } }
    );

    if (!record) return;

    const filter = {
      _id: record._id,
      sessionId: record.sessionId,
      leaseToken,
      status: 'processing',
    };

    try {
      const segments = [];

      for (const chunk of [...record.chunks].sort((a, b) => a.index - b.index)) {
        if (chunk.segments === undefined) {
          if (record.audioExpired)
            throw Object.assign(Error('AI_AUDIO_EXPIRED'), {
              code: 'AI_AUDIO_EXPIRED',
            });

          const result = await client.transcribe(await files.read(chunk.key), {
            format: chunk.format,
            offset: chunk.offset,
            duration: chunk.duration,
            ...(record.speechLanguage && record.speechLanguage !== 'auto'
              ? { language: record.speechLanguage }
              : {}),
          });
          const partial = [...segments, ...result.segments].sort((a, b) => a.start - b.start);

          if (partial.length > 6000 || JSON.stringify(partial).length > 1000000)
            throw Object.assign(Error('AI_TRANSCRIPT_TOO_LONG'), {
              code: 'AI_TRANSCRIPT_TOO_LONG',
            });

          const updated = await Recording.updateOne(
            { ...filter, 'chunks.index': chunk.index },
            {
              $set: {
                'chunks.$.segments': result.segments,
                'chunks.$.cost': result.cost,
                'chunks.$.detectedLanguage': result.detectedLanguage || null,
                'chunks.$.qualityWarnings': result.qualityWarnings || [],
                segments: partial,
                leaseUntil: new Date(Date.now() + 120000),
              },
            }
          );

          if (!updated.matchedCount) return;

          chunk.segments = result.segments;
          chunk.qualityWarnings = result.qualityWarnings || [];
        }

        segments.push(...chunk.segments.map((item) => (item.toObject ? item.toObject() : item)));
      }

      segments.sort((a, b) => a.start - b.start);

      if (segments.length > 6000 || JSON.stringify(segments).length > 1000000)
        throw Object.assign(Error('AI_TRANSCRIPT_TOO_LONG'), {
          code: 'AI_TRANSCRIPT_TOO_LONG',
        });

      if (
        !(
          await Recording.updateOne(filter, {
            $set: { segments, leaseUntil: new Date(Date.now() + 120000) },
          })
        ).matchedCount
      )
        return;

      if (!segments.length) {
        await Recording.updateOne(filter, {
          $set: { status: 'empty', summary: null, error: null },
        });

        return;
      }

      const warnings = [...new Set(record.chunks.flatMap((chunk) => chunk.qualityWarnings || []))];

      if (segments.filter((segment) => segment.uncertain).length >= segments.length / 2)
        warnings.push('low_confidence');

      if (warnings.length) {
        await Recording.updateOne(filter, {
          $set: {
            status: 'needs_review',
            summary: null,
            error: 'AI_TRANSCRIPT_REVIEW_REQUIRED',
            qualityWarnings: [...new Set(warnings)],
          },
        });

        return;
      }

      if (
        !(
          await Recording.updateOne(filter, {
            $set: {
              stage: 'summary',
              leaseUntil: new Date(Date.now() + 120000),
            },
          })
        ).matchedCount
      )
        return;

      const result = await client.summarize(segments, record.locale);

      if (Object.values(result.summary).every((items) => !items.length)) {
        await Recording.updateOne(filter, {
          $set: {
            status: 'needs_review',
            summary: null,
            error: 'AI_SUMMARY_EMPTY',
            qualityWarnings: ['empty_summary'],
          },
        });

        return;
      }

      await Recording.updateOne(filter, {
        $set: {
          summary: result.summary,
          summaryCost: result.cost,
          status: 'ready',
          error: null,
        },
      });
    } catch (e) {
      await Recording.updateOne(filter, {
        $set: {
          status: 'failed',
          error: e.code?.startsWith('AI_') ? e.code : 'AI_PROCESSING_FAILED',
          providerStatus: Number.isInteger(e.providerStatus) ? e.providerStatus : null,
          summary: null,
        },
      });
    }
  } finally {
    running = false;
  }
}

function start() {
  let dead = false;
  const run = () => {
    if (!dead) void tick().catch(() => console.error('Recording worker unavailable'));
  };

  run();

  const timer = setInterval(run, 5000);

  timer.unref();

  return () => {
    dead = true;
    clearInterval(timer);
  };
}

module.exports = { tick, start, remove, maintain };
