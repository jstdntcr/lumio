'use strict';

const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const files = require('../storage/files');
const { Material, Tutor, Lesson, Subject, sequelize } = require('../models');
const { fail } = require('./auth');
const v = require('../controllers/documentValidation');

async function create(user, file, body) {
  let key;
  let committed = false;

  try {
    if (!file) throw fail('file is required', 400);

    if (
      Object.keys(body).some(
        (k) => !['title', 'description', 'subjectId', 'lessonIds', 'tutorId'].includes(k)
      )
    )
      throw fail('Unsupported upload field', 400);

    if (body.tutorId !== undefined) v.sqlId(body.tutorId);

    await fs.chmod(file.path, 0o600);

    const info = await files.inspect(file);
    let tutorId;

    if (user.role === 'admin') tutorId = v.sqlId(body.tutorId);
    else {
      const tutor = await Tutor.findOne({ where: { userId: user.id } });

      if (!tutor || (body.tutorId !== undefined && Number(body.tutorId) !== tutor.id))
        throw fail('Forbidden', 403);

      tutorId = tutor.id;
    }

    const title = v.text(body.title ?? info.name, 255);
    const description = body.description === undefined ? null : v.text(body.description, 5000);
    const subjectId =
      body.subjectId === undefined || body.subjectId === '' ? null : v.sqlId(body.subjectId);
    let lessonIds = [];

    if (body.lessonIds !== undefined) {
      try {
        lessonIds = JSON.parse(body.lessonIds);
      } catch {
        throw fail('lessonIds must be a JSON array', 400);
      }

      lessonIds = require('../controllers/relations').ids({ lessonIds }, 'lessonIds', 'lessonId');
    }
    // multipart fields are not trusted; storage metadata and URLs are server generated.
    key = randomUUID() + info.extension;
    await fs.rename(file.path, files.keyPath(key));

    const result = await sequelize.transaction(async (transaction) => {
      const tutor = await Tutor.findByPk(tutorId, { transaction });

      if (!tutor) throw fail('Tutor not found', 400);

      if (subjectId && !(await Subject.findByPk(subjectId, { transaction })))
        throw fail('Subject not found', 400);

      if (lessonIds.length) {
        const lessons = await Lesson.findAll({
          where: { id: lessonIds },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (lessons.length !== lessonIds.length) throw fail('Lesson not found', 400);

        if (user.role !== 'admin' && lessons.some((lesson) => lesson.tutorId !== tutorId))
          throw fail('Forbidden', 403);
      }

      const material = await Material.create(
        {
          title,
          uploadedBy: user.id,
          description,
          tutorId,
          subjectId,
          type: 'file',
          fileUrl: 'pending',
          fileName: info.name,
          fileSize: file.size,
          mimeType: info.mime,
          storageKey: key,
        },
        { transaction }
      );

      await material.update({ fileUrl: `/api/materials/${material.id}/download` }, { transaction });

      if (lessonIds.length) await material.setLessons(lessonIds, { transaction });
      await require('./notifications').materialAdded(material.id, lessonIds, user.id, transaction);

      return material.id;
    });

    committed = true;

    return result;
  } finally {
    if (!committed && key) await files.remove(key);

    if (file)
      await fs.unlink(file.path).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
  }
}

module.exports = { create };
