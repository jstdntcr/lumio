'use strict';

const { Schema } = require('mongoose');
const { connection } = require('../config/mongo');
const id = {
  type: Number,
  required: true,
  min: 1,
  validate: Number.isSafeInteger,
};
const review = new Schema(
  {
    tutorId: id,
    studentId: id,
    authorId: id,
    authorName: { type: String, required: true, maxlength: 255 },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: Number.isInteger,
    },
    comment: { type: String, required: true, trim: true, maxlength: 5000 },
    likes: [{ _id: false, userId: id, createdAt: { type: Date, default: Date.now } }],
    replies: [
      {
        authorId: id,
        authorName: { type: String, required: true, maxlength: 255 },
        text: { type: String, required: true, trim: true, maxlength: 2000 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true, bufferCommands: false, versionKey: false }
);

review.index({ tutorId: 1, studentId: 1 }, { unique: true });

review.index({ tutorId: 1, _id: -1 });

const chat = new Schema(
  {
    lessonId: id,
    senderId: id,
    clientMessageId: { type: String, maxlength: 64 },
    editedAt: { type: Date, default: null },
    senderRole: { type: String, required: true, enum: ['student', 'tutor'] },
    senderName: { type: String, required: true, maxlength: 255 },
    text: { type: String, required: true, trim: true, maxlength: 4000 },
    readBy: [{ _id: false, userId: id, readAt: { type: Date, default: Date.now } }],
  },
  { timestamps: true, bufferCommands: false, versionKey: false }
);

chat.index({ lessonId: 1, _id: -1 });

chat.index(
  { lessonId: 1, senderId: 1, clientMessageId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientMessageId: { $type: 'string' } },
  }
);

module.exports = {
  Review: connection.model('Review', review),
  ChatMessage: connection.model('ChatMessage', chat),
};
