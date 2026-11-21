'use strict';
const { scope } = require('../middleware/access');
const { Material, Tutor, Subject, Lesson, sequelize } = require('../models');
const { ids } = require('./relations');

const MATERIAL_INCLUDE = [
  { model: Tutor,   as: 'tutor',   attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Lesson,  as: 'lessons', through: { attributes: [] },  attributes: ['id', 'topic'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const { tutorId, subjectId, lessonId } = req.query;
    const where = {};
    if (tutorId)   where.tutorId   = parseInt(tutorId);
    if (subjectId) where.subjectId = parseInt(subjectId);
    if (lessonId)  where.id = { [require('sequelize').Op.in]: (await sequelize.models.LessonMaterials.findAll({ where: { lessonId: Number(lessonId) }, attributes: ['materialId'] })).map(row => row.materialId) };

    const materials = await Material.findAll({ where: scope(req, where), include: MATERIAL_INCLUDE, order: [['createdAt', 'DESC']] });
    res.json(materials);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const material = await Material.findByPk(req.params.id, { include: MATERIAL_INCLUDE });
    if (!material) return res.status(404).json({ error: 'Material not found' });
    res.json(material);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'lessonIds', 'lessonId', false);
    const { title, description, type, fileUrl, fileName, mimeType, fileSize, tutorId, subjectId } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'title is required' });
    if (!fileUrl?.trim()) return res.status(400).json({ error: 'fileUrl is required' });

    const material = await sequelize.transaction(async transaction => {
      const record = await Material.create({ title: title.trim(), description, type, fileUrl, fileName, mimeType, fileSize, tutorId, subjectId }, { transaction });
      if (relationIds !== undefined) await record.setLessons(relationIds, { transaction });
      return record;
    });
    const result = await Material.findByPk(material.id, { include: MATERIAL_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'lessonIds', 'lessonId');
    const material = await Material.findByPk(req.params.id);
    if (!material) return res.status(404).json({ error: 'Material not found' });

    const allowed = ['title', 'description', 'type', 'fileUrl', 'fileName', 'mimeType', 'fileSize', 'subjectId'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await sequelize.transaction(async transaction => {
      await material.reload({ transaction, lock: transaction.LOCK.UPDATE });
      await material.update(updates, { transaction });
      if (relationIds !== undefined) await material.setLessons(relationIds, { transaction });
    });

    const result = await Material.findByPk(material.id, { include: MATERIAL_INCLUDE });
    res.json(result);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const material = await Material.findByPk(req.params.id);
    if (!material) return res.status(404).json({ error: 'Material not found' });
    await material.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
