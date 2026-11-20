'use strict';
const { Op } = require('sequelize');
const { Lesson, Tutor, Student, Subject } = require('../models');

const LESSON_INCLUDE = [
  { model: Tutor,   as: 'tutor',   attributes: ['id', 'name', 'photoUrl'] },
  { model: Student, as: 'student', attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
];

const ALLOWED_STATUSES = ['planned', 'done', 'cancelled'];

exports.getAll = async (req, res, next) => {
  try {
    const { tutorId, studentId, status, from, to, limit = 20, offset = 0 } = req.query;

    const where = {};
    if (tutorId)   where.tutorId   = parseInt(tutorId);
    if (studentId) where.studentId = parseInt(studentId);
    if (status && ALLOWED_STATUSES.includes(status)) where.status = status;
    if (from || to) {
      where.scheduledAt = {};
      if (from) where.scheduledAt[Op.gte] = new Date(from);
      if (to)   where.scheduledAt[Op.lte] = new Date(to);
    }

    const { count, rows } = await Lesson.findAndCountAll({
      where,
      include: LESSON_INCLUDE,
      limit:  Math.min(parseInt(limit) || 20, 100),
      offset: Math.max(parseInt(offset) || 0, 0),
      order:  [['scheduledAt', 'ASC']],
      distinct: true,
    });

    res.json({ total: count, limit: parseInt(limit), offset: parseInt(offset), items: rows });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const lesson = await Lesson.findByPk(req.params.id, { include: LESSON_INCLUDE });
    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
    res.json(lesson);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { tutorId, studentId, subjectId, topic, scheduledAt, durationMinutes, meetingLink, notes } = req.body;
    if (!tutorId)     return res.status(400).json({ error: 'tutorId is required' });
    if (!studentId)   return res.status(400).json({ error: 'studentId is required' });
    if (!topic?.trim()) return res.status(400).json({ error: 'topic is required' });
    if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt is required' });

    const lesson = await Lesson.create({ tutorId, studentId, subjectId, topic: topic.trim(), scheduledAt, durationMinutes, meetingLink, notes });
    const result = await Lesson.findByPk(lesson.id, { include: LESSON_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const lesson = await Lesson.findByPk(req.params.id);
    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });

    const allowed = ['topic', 'scheduledAt', 'durationMinutes', 'meetingLink', 'notes', 'subjectId'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await lesson.update(updates);

    const result = await Lesson.findByPk(lesson.id, { include: LESSON_INCLUDE });
    res.json(result);
  } catch (err) { next(err); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${ALLOWED_STATUSES.join(', ')}` });
    }
    const lesson = await Lesson.findByPk(req.params.id);
    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
    await lesson.update({ status });
    res.json({ id: lesson.id, status: lesson.status });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const lesson = await Lesson.findByPk(req.params.id);
    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });
    await lesson.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
