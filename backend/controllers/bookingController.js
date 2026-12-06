'use strict';

const { httpError } = require('../services/errors');

const { scope } = require('../middleware/access');
const { Booking, Tutor, Student, Subject, Lesson, sequelize } = require('../models');

const BOOKING_INCLUDE = [
  {
    model: Tutor,
    as: 'tutor',
    attributes: ['id', 'name', 'photoUrl', 'hourlyRate'],
  },
  { model: Student, as: 'student', attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
];

const ALLOWED_STATUSES = ['pending', 'accepted', 'rejected'];

exports.getAll = async (req, res, next) => {
  try {
    const { tutorId, studentId, status } = req.query;

    const where = {};

    if (tutorId) where.tutorId = parseInt(tutorId);

    if (studentId) where.studentId = parseInt(studentId);

    if (status && ALLOWED_STATUSES.includes(status)) where.status = status;

    const bookings = await Booking.findAll({
      where: scope(req, where),
      include: BOOKING_INCLUDE,
      order: [['createdAt', 'DESC']],
    });

    res.json(bookings);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const booking = await Booking.findByPk(req.params.id, {
      include: BOOKING_INCLUDE,
    });

    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    res.json(booking);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const { tutorId, studentId, subjectId, message, requestedAt } = req.body;

    if (!tutorId) return res.status(400).json({ error: 'tutorId is required' });

    if (!studentId) return res.status(400).json({ error: 'studentId is required' });

    if (requestedAt !== undefined && !require('../services/input').futureTime(requestedAt))
      return res.status(400).json({ error: 'Choose a future time' });

    if (message != null && (typeof message !== 'string' || message.trim().length > 2000))
      return res.status(400).json({ error: 'Message must be at most 2000 characters' });

    const booking = await sequelize.transaction(async (transaction) => {
      const tutor = await Tutor.findByPk(tutorId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });
      const user = tutor && (await tutor.getUser({ transaction }));

      if (!tutor?.isActive || !user?.isActive || user.role !== 'tutor')
        throw httpError('Tutor is unavailable', 400);

      if (subjectId && !(await tutor.hasSubject(Number(subjectId), { transaction })))
        throw httpError('Tutor does not teach this subject', 400);

      const created = await Booking.create(
        {
          tutorId,
          studentId,
          subjectId,
          message: message?.trim() || null,
          requestedAt: requestedAt || new Date(),
        },
        { transaction }
      );
      await require('../services/notifications').bookingRequested(created, transaction);
      return created;
    });
    const result = await Booking.findByPk(booking.id, {
      include: BOOKING_INCLUDE,
    });

    await require('../realtime/events').publish('booking:requested', {
      bookingId: booking.id,
      tutorId: booking.tutorId,
      studentId: booking.studentId,
      status: booking.status,
      lessonId: booking.lessonId,
    });
    res.status(201).json(result);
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

    const result = await sequelize.transaction(async (transaction) => {
      const booking = await Booking.findByPk(req.params.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!booking) throw httpError('Booking not found', 404);

      const changed = booking.status !== status;

      if (booking.status !== status && booking.status !== 'pending') {
        throw httpError('A resolved booking cannot change status', 409);
      }

      if (status === 'accepted' && (booking.status === 'pending' || !booking.lessonId)) {
        if (req.body.lessonId) {
          const lesson = await Lesson.findByPk(req.body.lessonId, {
            transaction,
            lock: transaction.LOCK.UPDATE,
          });

          if (
            !lesson ||
            lesson.tutorId !== booking.tutorId ||
            lesson.subjectId !== booking.subjectId ||
            lesson.status !== 'planned'
          ) {
            throw httpError('Lesson must be planned and match the booking tutor and subject', 400);
          }

          await lesson.addStudent(booking.studentId, { transaction });
          booking.lessonId = lesson.id;
        } else {
          const { topic, scheduledAt = booking.requestedAt, durationMinutes = 60 } = req.body;

          if (typeof topic !== 'string' || !topic.trim() || !scheduledAt) {
            throw httpError('topic and scheduledAt are required to accept a booking', 400);
          }

          if (!require('../services/input').futureTime(scheduledAt))
            throw httpError('Choose a future lesson time', 400);

          const lesson = await Lesson.create(
            {
              tutorId: booking.tutorId,
              subjectId: booking.subjectId,
              topic: topic.trim(),
              scheduledAt,
              durationMinutes,
            },
            { transaction }
          );

          await lesson.addStudent(booking.studentId, { transaction });
          booking.lessonId = lesson.id;
        }
      }

      await booking.update({ status, lessonId: booking.lessonId }, { transaction });
      if (changed) {
        await require('../services/notifications').bookingResolved(booking, transaction);
        if (booking.lessonId)
          await require('../services/notifications').lessonChanged(
            booking.lessonId,
            'created',
            booking.id,
            transaction
          );
      }

      return {
        id: booking.id,
        status: booking.status,
        lessonId: booking.lessonId,
        tutorId: booking.tutorId,
        studentId: booking.studentId,
        changed,
      };
    });

    if (result.changed)
      await require('../realtime/events').publish('booking:updated', {
        bookingId: result.id,
        tutorId: result.tutorId,
        studentId: result.studentId,
        status: result.status,
        lessonId: result.lessonId,
      });

    res.json({
      id: result.id,
      status: result.status,
      lessonId: result.lessonId,
    });
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const booking = await Booking.findByPk(req.params.id);

    if (!booking) return res.status(404).json({ error: 'Booking not found' });

    await booking.destroy();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};
