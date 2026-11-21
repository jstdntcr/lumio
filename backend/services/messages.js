'use strict';
const { ChatMessage } = require('../mongo');
const { lessonAccess } = require('./lessonAccess');
const { fail } = require('./auth');
exports.send = async (user, lessonId, text) => {
  await lessonAccess(user, lessonId, true);
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 4000) throw fail('text must contain 1–4000 characters', 400);
  return ChatMessage.create({ lessonId, senderId: user.id, senderRole: user.role, senderName: user.name || user.role, text: text.trim(), readBy: [{ userId: user.id }] });
};
