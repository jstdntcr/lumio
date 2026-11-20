'use strict';
const { Booking, Tutor, Student, Subject } = require('../models');

const BOOKING_INCLUDE = [
  { model: Tutor,   as: 'tutor',   attributes: ['id', 'name', 'photoUrl', 'hourlyRate'] },
  { model: Student, as: 'student', attributes: ['id', 'name'] },
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
];

const ALLOWED_STATUSES = ['pending', 'accepted', 'rejected'];

exports.getAll = async (req, res, next) => {
  try {
    const { tutorId, studentId, status } = req.query;

    const where = {};
    if (tutorId)   where.tutorId   = parseInt(tutorId);
    if (studentId) where.studentId = parseInt(studentId);
    if (status && ALLOWED_STATUSES.includes(status)) where.status = status;

    const bookings = await Booking.findAll({
      where,
      include: BOOKING_INCLUDE,
      order: [['createdAt', 'DESC']],
    });

    res.json(bookings);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const booking = await Booking.findByPk(req.params.id, { include: BOOKING_INCLUDE });
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    res.json(booking);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { tutorId, studentId, subjectId, message, requestedAt } = req.body;
    if (!tutorId)   return res.status(400).json({ error: 'tutorId is required' });
    if (!studentId) return res.status(400).json({ error: 'studentId is required' });

    const booking = await Booking.create({
      tutorId, studentId, subjectId, message,
      requestedAt: requestedAt || new Date(),
    });
    const result = await Booking.findByPk(booking.id, { include: BOOKING_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({ error: `status must be one of: ${ALLOWED_STATUSES.join(', ')}` });
    }
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    await booking.update({ status });
    res.json({ id: booking.id, status: booking.status });
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const booking = await Booking.findByPk(req.params.id);
    if (!booking) return res.status(404).json({ error: 'Booking not found' });
    await booking.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
