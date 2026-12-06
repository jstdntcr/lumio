'use strict';

const { scope } = require('../middleware/access');
const { Op } = require('sequelize');
const { Lesson, Tutor, Student, Subject, sequelize } = require('../models');
const { ids } = require('./relations');

const LESSON_INCLUDE = [
  { model: Tutor, as: 'tutor', attributes: ['id', 'name', 'photoUrl'] },
  {
    model: Student,
    as: 'students',
    through: { attributes: [] },
    attributes: ['id', 'name'],
  },
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
];

const ALLOWED_STATUSES = ['planned', 'done', 'cancelled'];

exports.getAll = async (req, res, next) => {
  try {
    const {
      tutorId,
      studentId,
      subjectId,
      withoutSubject,
      status,
      from,
      to,
      limit = 20,
      offset = 0,
    } = req.query;

    const where = {};

    if (tutorId) where.tutorId = parseInt(tutorId);

    if (subjectId) where.subjectId = Number(subjectId);

    if (withoutSubject === 'true') where.subjectId = null;

    if (studentId)
      where.id = {
        [Op.in]: (
          await sequelize.models.LessonStudents.findAll({
            where: { studentId: Number(studentId) },
            attributes: ['lessonId'],
          })
        ).map((row) => row.lessonId),
      };

    if (status && ALLOWED_STATUSES.includes(status)) where.status = status;

    if (from || to) {
      where.scheduledAt = {};

      if (from) where.scheduledAt[Op.gte] = new Date(from);

      if (to) where.scheduledAt[Op.lte] = new Date(to);
    }

    const { count, rows } = await Lesson.findAndCountAll({
      where: scope(req, where),
      include: LESSON_INCLUDE,
      limit: Math.min(Number(limit), 100),
      offset: Number(offset),
      order: [
        ['scheduledAt', req.query.order?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC'],
        ['id', 'ASC'],
      ],
      distinct: true,
    });

    res.json({
      total: count,
      limit: Math.min(Number(limit), 100),
      offset: Number(offset),
      items: rows,
    });
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const lesson = await Lesson.findByPk(req.params.id, {
      include: LESSON_INCLUDE,
    });

    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });

    res.json(lesson);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'studentIds', 'studentId', true);
    const { tutorId, subjectId, topic, scheduledAt, durationMinutes, meetingLink, notes } =
      req.body;

    if (!tutorId) return res.status(400).json({ error: 'tutorId is required' });

    if (!topic?.trim()) return res.status(400).json({ error: 'topic is required' });

    if (!scheduledAt) return res.status(400).json({ error: 'scheduledAt is required' });

    const lesson = await sequelize.transaction(async (transaction) => {
      const record = await Lesson.create(
        {
          tutorId,
          subjectId,
          topic: topic.trim(),
          scheduledAt,
          durationMinutes,
          meetingLink,
          notes,
        },
        { transaction }
      );

      if (relationIds !== undefined) await record.setStudents(relationIds, { transaction });

      await require('../services/notifications').lessonChanged(
        record.id,
        'created',
        record.id,
        transaction
      );
      return record;
    });
    const result = await Lesson.findByPk(lesson.id, {
      include: LESSON_INCLUDE,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'studentIds', 'studentId');

    if (relationIds !== undefined && !relationIds.length)
      return res.status(400).json({ error: 'studentIds must not be empty' });

    const lesson = await Lesson.findByPk(req.params.id);

    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });

    const allowed = [
      'topic',
      'scheduledAt',
      'durationMinutes',
      'meetingLink',
      'notes',
      'subjectId',
    ];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );

    await sequelize.transaction(async (transaction) => {
      await lesson.reload({ transaction, lock: transaction.LOCK.UPDATE });
      await lesson.update(updates, { transaction });

      if (relationIds !== undefined) await lesson.setStudents(relationIds, { transaction });
      await require('../services/notifications').lessonChanged(
        lesson.id,
        'updated',
        +lesson.updatedAt,
        transaction
      );
    });

    const result = await Lesson.findByPk(lesson.id, {
      include: LESSON_INCLUDE,
    });

    await require('../realtime/events').publish('lesson:updated', {
      lessonId: lesson.id,
      status: lesson.status,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `status must be one of: ${ALLOWED_STATUSES.join(', ')}`,
      });
    }

    const lesson = await Lesson.findByPk(req.params.id);

    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });

    await sequelize.transaction(async (transaction) => {
      await lesson.reload({ transaction, lock: transaction.LOCK.UPDATE });
      if (lesson.status === status) return;
      await lesson.update({ status }, { transaction });
      await require('../services/notifications').lessonChanged(
        lesson.id,
        status,
        +lesson.updatedAt,
        transaction
      );
    });
    await require('../realtime/events').publish('lesson:updated', {
      lessonId: lesson.id,
      status: lesson.status,
    });
    res.json({ id: lesson.id, status: lesson.status });
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const lesson = await Lesson.findByPk(req.params.id);

    if (!lesson) return res.status(404).json({ error: 'Lesson not found' });

    await lesson.destroy();
    // The worker also reconciles deletions after a crash or a Mongo outage.
    try {
      const Recording = require('../mongo/LessonRecording');
      const recording = await Recording.findOne({ lessonId: lesson.id });

      if (recording) await require('../services/recordingWorker').remove(recording);
    } catch {}

    await require('../realtime/events').publish('lesson:updated', {
      lessonId: lesson.id,
      status: 'deleted',
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};
