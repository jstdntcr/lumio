'use strict';

const { Schema } = require('mongoose');
const { connection } = require('../config/mongo');
const segment = new Schema(
  {
    start: Number,
    end: Number,
    text: String,
    speaker: { type: String, default: null },
    uncertain: Boolean,
  },
  { _id: false }
);
const chunk = new Schema(
  {
    index: Number,
    key: String,
    digest: String,
    format: String,
    offset: Number,
    duration: Number,
    size: Number,
    segments: { type: [segment], default: undefined },
    cost: Number,
    detectedLanguage: String,
    qualityWarnings: { type: [String], default: [] },
  },
  { _id: false }
);
const schema = new Schema(
  {
    lessonId: { type: Number, required: true, unique: true },
    sessionId: { type: String, required: true },
    ownerId: Number,
    locale: { type: String, enum: ['ru', 'en', 'be'] },
    status: {
      type: String,
      enum: [
        'recording',
        'interrupted',
        'queued',
        'processing',
        'failed',
        'ready',
        'empty',
        'needs_review',
      ],
      default: 'recording',
    },
    speechLanguage: {
      type: String,
      enum: ['auto', 'ru', 'en', 'be'],
      default: 'auto',
    },
    qualityWarnings: { type: [String], default: [] },
    chunks: { type: [chunk], default: [] },
    expectedChunks: Number,
    heartbeatAt: Date,
    expiresAt: Date,
    audioExpired: { type: Boolean, default: false },
    incomplete: { type: Boolean, default: false },
    segments: { type: [segment], default: [] },
    summary: { type: Schema.Types.Mixed, default: null },
    error: String,
    leaseUntil: Date,
    leaseToken: String,
    stage: { type: String, enum: ['transcription', 'summary'] },
    providerStatus: Number,
    summaryCost: Number,
    models: Schema.Types.Mixed,
  },
  { timestamps: true, bufferCommands: false }
);

schema.index({ status: 1, leaseUntil: 1 });

module.exports = connection.model('LessonRecording', schema);
