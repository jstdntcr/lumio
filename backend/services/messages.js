'use strict';

const { ChatMessage } = require('../mongo');
const { connection } = require('../config/mongo');
const { lessonAccess } = require('./lessonAccess');
const { fail } = require('./auth');
const events = require('../realtime/events');
const ready = () => {
  if (connection.readyState !== 1) throw fail('Document storage unavailable', 503);
};

exports.send = async (user, lessonId, text, clientMessageId) => {
  ready();
  await lessonAccess(user, lessonId, true);

  if (typeof text !== 'string' || !text.trim() || text.trim().length > 4000)
    throw fail('text must contain 1–4000 characters', 400);

  if (
    clientMessageId !== undefined &&
    (typeof clientMessageId !== 'string' || !/^[\w-]{1,64}$/.test(clientMessageId))
  )
    throw fail('Invalid clientMessageId', 400);

  const data = {
    lessonId,
    senderId: user.id,
    senderRole: user.role,
    senderName: user.name || user.role,
    text: text.trim(),
    readBy: [{ userId: user.id }],
    ...(clientMessageId !== undefined ? { clientMessageId } : {}),
  };
  let message;

  try {
    message = await ChatMessage.create(data);
  } catch (e) {
    if (e.code !== 11000 || clientMessageId === undefined) throw e;

    message = await ChatMessage.findOne({
      lessonId,
      senderId: user.id,
      clientMessageId,
    });

    if (!message || message.text !== data.text)
      throw fail('clientMessageId was used with different text', 409);

    return message;
  }

  await events.publish('chat:message', message.toObject());
  await require('./notifications')
    .chatMessage(message)
    .catch(() => console.error('Chat email enqueue failed'));

  return message;
};

exports.markRead = async (user, lessonId, messageId) => {
  ready();
  await lessonAccess(user, lessonId);

  const id = require('../controllers/documentValidation').mongoId(messageId);
  const item = await ChatMessage.findOne({ _id: id, lessonId });

  if (!item) throw fail('Message not found', 404);

  await ChatMessage.updateOne(
    { _id: id, lessonId, 'readBy.userId': { $ne: user.id } },
    { $push: { readBy: { userId: user.id, readAt: new Date() } } }
  );

  const result = await ChatMessage.findById(id);

  if (!result) throw fail('Message not found', 404);

  await events.publish('chat:read', {
    lessonId,
    messageId: id,
    userId: user.id,
    readAt: result.readBy.find((r) => r.userId === user.id)?.readAt,
  });

  return result;
};

exports.edit = async (user, lessonId, messageId, text, expectedText) => {
  ready();
  await lessonAccess(user, lessonId, true);
  const id = require('../controllers/documentValidation').mongoId(messageId);
  if (
    typeof text !== 'string' ||
    !text.trim() ||
    text.trim().length > 4000 ||
    typeof expectedText !== 'string' ||
    expectedText.length > 4000
  )
    throw fail('Invalid message text', 400);
  const message = await ChatMessage.findOne({ _id: id, lessonId }).lean();
  if (!message) throw fail('Message not found', 404);
  if (message.senderId !== user.id) throw fail('Only the author can edit a message', 403);
  const result = await ChatMessage.findOneAndUpdate(
    { _id: id, lessonId, senderId: user.id, text: expectedText },
    { $set: { text: text.trim(), editedAt: new Date() } },
    { new: true, runValidators: true }
  );
  if (!result) throw fail('The message has changed. Reload and retry', 409);
  await events.publish('chat:updated', result.toObject());
  return result;
};
