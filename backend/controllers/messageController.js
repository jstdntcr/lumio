'use strict';

const { ChatMessage } = require('../mongo');
const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const messages = require('../services/messages');
const v = require('./documentValidation');

exports.list = v.run(async (req, res) => {
  const lessonId = v.sqlId(req.params.lessonId);

  await lessonAccess(req.user, lessonId);

  const { limit, before } = v.page(req.query);
  const rows = await ChatMessage.find({
    lessonId,
    ...(before ? { _id: { $lt: before } } : {}),
  })
    .sort({ _id: -1 })
    .limit(limit + 1)
    .lean();
  const items = rows.slice(0, limit);
  const nextCursor = rows.length > limit ? String(items[items.length - 1]._id) : null;

  res.json({ items: items.reverse(), nextCursor });
});

exports.create = v.run(async (req, res) =>
  res
    .status(201)
    .json(
      await messages.send(
        req.user,
        v.sqlId(req.params.lessonId),
        req.body.text,
        req.body.clientMessageId
      )
    )
);

exports.read = v.run(async (req, res) => {
  res.json(await messages.markRead(req.user, v.sqlId(req.params.lessonId), req.params.messageId));
});

exports.edit = v.run(async (req, res) => {
  res.json(
    await messages.edit(
      req.user,
      v.sqlId(req.params.lessonId),
      req.params.messageId,
      req.body.text,
      req.body.expectedText
    )
  );
});

exports.remove = v.run(async (req, res) => {
  if (req.user.role !== 'admin') throw fail('Forbidden', 403);

  const lessonId = v.sqlId(req.params.lessonId);

  await lessonAccess(req.user, lessonId);

  if (
    !(
      await ChatMessage.deleteOne({
        _id: v.mongoId(req.params.messageId),
        lessonId,
      })
    ).deletedCount
  )
    throw fail('Message not found', 404);

  await require('../realtime/events').publish('chat:deleted', {
    lessonId,
    messageId: req.params.messageId,
  });
  res.status(204).end();
});
