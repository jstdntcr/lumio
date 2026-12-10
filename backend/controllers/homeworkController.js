'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { sequelize, HomeworkSubmission, User } = require('../models');
const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const { run, text, sqlId } = require('./documentValidation');
const files = require('../storage/files');
const download = require('../storage/download');
const { homeworkImage } = require('../storage/lessonImages');
const events = require('../realtime/events');

const include = { model: User, as: 'student', attributes: ['id', 'name'] };
const whereFor = (req) => ({
  lessonId: req.lessonId,
  ...(req.user.role === 'student' && { studentUserId: req.user.id }),
});
const publicFields = (row) => ({
  id: row.id,
  student: row.student,
  fileName: row.fileName,
  createdAt: row.createdAt,
  feedback: row.feedback,
  reviewStatus: row.reviewStatus,
  reviewedAt: row.reviewedAt,
});
const publish = (row) =>
  events.publish('lesson:homework-updated', {
    lessonId: row.lessonId,
    studentUserId: row.studentUserId,
  });

exports.list = run(async (req, res) => {
  const rows = await HomeworkSubmission.findAll({
    where: whereFor(req),
    include,
    order: [['id', 'DESC']],
  });

  res.json(rows.map(publicFields));
});

exports.submit = run(async (req, res) => {
  const { file } = req;

  if (!file) throw fail('file is required', 400);

  let key;
  let committed = false;

  try {
    const name = files.originalName(file);
    const extension = path.extname(name).toLowerCase();
    const imageMime = name.length <= 255 && (await homeworkImage(file, extension));
    const info = imageMime ? { name, extension, mime: imageMime } : await files.inspect(file);

    key = randomUUID() + info.extension;
    await fs.chmod(file.path, 0o600);
    await fs.rename(file.path, files.keyPath(key));

    const row = await sequelize.transaction(async (transaction) => {
      const lesson = await lessonAccess(req.user, req.lessonId, true, transaction);
      if (lesson.status === 'cancelled') throw fail('Lesson cancelled', 409);

      return HomeworkSubmission.create(
        {
          ...whereFor(req),
          storageKey: key,
          fileName: info.name,
          mimeType: info.mime,
        },
        { transaction }
      );
    });

    committed = true;
    row.student = { id: req.user.id, name: req.user.name };
    await publish(row);
    res.status(201).json(publicFields(row));
  } finally {
    await Promise.all([
      fs.unlink(file.path).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
      }),
      !committed && key && files.remove(key),
    ]);
  }
});

exports.download = run(async (req, res) => {
  const row = await HomeworkSubmission.findOne({
    where: { ...whereFor(req), id: sqlId(req.params.submissionId) },
  });

  if (!row) throw fail('Submission not found', 404);

  await download(req, res, row);
});

exports.review = run(async (req, res) => {
  const id = sqlId(req.params.submissionId);
  const { status, feedback } = req.body;

  if (!['accepted', 'revision'].includes(status)) throw fail('Invalid review status', 400);

  const comment = status === 'revision' || feedback ? text(feedback, 5000) : null;

  const row = await sequelize.transaction(async (transaction) => {
    await lessonAccess(req.user, req.lessonId, true, transaction);

    const row = await HomeworkSubmission.findOne({
      where: { id, lessonId: req.lessonId },
      include,
      transaction,
    });

    if (!row) throw fail('Submission not found', 404);
    if (row.reviewedAt) throw fail('Submission already reviewed', 409);

    await row.update(
      { reviewStatus: status, feedback: comment, reviewedAt: new Date() },
      { transaction }
    );

    return row;
  });

  await publish(row);
  res.json(publicFields(row));
});
