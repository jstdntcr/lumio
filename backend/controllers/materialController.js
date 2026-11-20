'use strict';
const { Material, Tutor, Subject, Lesson } = require('../models');

const MATERIAL_INCLUDE = [
  { model: Tutor,   as: 'tutor',   attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name'] },
  { model: Lesson,  as: 'lesson',  attributes: ['id', 'topic'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const { tutorId, subjectId, lessonId } = req.query;
    const where = {};
    if (tutorId)   where.tutorId   = parseInt(tutorId);
    if (subjectId) where.subjectId = parseInt(subjectId);
    if (lessonId)  where.lessonId  = parseInt(lessonId);

    const materials = await Material.findAll({ where, include: MATERIAL_INCLUDE, order: [['createdAt', 'DESC']] });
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
    const { title, description, type, fileUrl, fileName, mimeType, fileSize, tutorId, subjectId, lessonId } = req.body;
    if (!title?.trim()) return res.status(400).json({ error: 'title is required' });
    if (!fileUrl?.trim()) return res.status(400).json({ error: 'fileUrl is required' });

    const material = await Material.create({ title: title.trim(), description, type, fileUrl, fileName, mimeType, fileSize, tutorId, subjectId, lessonId });
    const result = await Material.findByPk(material.id, { include: MATERIAL_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const material = await Material.findByPk(req.params.id);
    if (!material) return res.status(404).json({ error: 'Material not found' });

    const allowed = ['title', 'description', 'type', 'fileUrl', 'fileName', 'mimeType', 'fileSize', 'subjectId', 'lessonId'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await material.update(updates);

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
