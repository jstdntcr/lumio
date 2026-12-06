'use strict';

const { Op } = require('sequelize');
const { User, Tutor, Student, Lesson, Booking, EmailOutbox, sequelize } = require('../models');

async function enqueue(
  recipients,
  kind,
  payload,
  eventKey,
  transaction,
  nextAttemptAt = new Date()
) {
  const users = await User.findAll({
    where: { id: [...new Set(recipients.filter(Boolean))] },
    attributes: ['id'],
    transaction,
  });
  if (!users.length) return;
  await EmailOutbox.bulkCreate(
    users.map((user) => ({ recipientId: user.id, kind, payload, eventKey, nextAttemptAt })),
    { transaction, ignoreDuplicates: true }
  );
}

async function studentRecipients(studentId, transaction) {
  const student = await Student.findByPk(studentId, {
    attributes: ['id', 'userId'],
    include: [{ model: User, as: 'parents', attributes: ['id'] }],
    transaction,
  });
  return student ? [student.userId, ...student.parents.map((user) => user.id)] : [];
}

async function lessonRecipients(lessonId, transaction) {
  const lesson = await Lesson.findByPk(lessonId, {
    include: [
      { model: Tutor, as: 'tutor', attributes: ['userId'] },
      { model: Student, as: 'students', attributes: ['id', 'userId'], through: { attributes: [] } },
    ],
    transaction,
  });
  if (!lesson) return [];
  const students = await Promise.all(
    lesson.students.map((student) => studentRecipients(student.id, transaction))
  );
  return [...new Set([lesson.tutor?.userId, ...students.flat()].filter(Boolean))];
}

exports.bookingRequested = async (booking, transaction) => {
  const tutor = await Tutor.findByPk(booking.tutorId, { attributes: ['userId'], transaction });
  await enqueue(
    [tutor?.userId],
    'booking_requested',
    { bookingId: booking.id },
    `booking:${booking.id}:requested`,
    transaction
  );
};

exports.bookingResolved = async (booking, transaction) => {
  await enqueue(
    await studentRecipients(booking.studentId, transaction),
    'booking_resolved',
    { bookingId: booking.id, status: booking.status },
    `booking:${booking.id}:${booking.status}`,
    transaction
  );
};

exports.lessonChanged = async (lessonId, action, revision, transaction) => {
  await enqueue(
    await lessonRecipients(lessonId, transaction),
    'lesson_changed',
    { lessonId, action },
    `lesson:${lessonId}:${action}:${revision}`,
    transaction
  );
};

exports.materialAdded = async (materialId, lessonIds, actorId, transaction) => {
  for (const lessonId of lessonIds)
    await enqueue(
      (await lessonRecipients(lessonId, transaction)).filter((id) => id !== actorId),
      'material_added',
      { lessonId, materialId },
      `material:${materialId}:lesson:${lessonId}`,
      transaction
    );
};

exports.accountChanged = async (userId, event, revision, transaction) => {
  await enqueue(
    [userId],
    'account_changed',
    { action: event },
    `account:${userId}:${event}:${revision}`,
    transaction
  );
};

exports.chatMessage = async (message) => {
  const bucket = Math.floor(Date.now() / 300000);
  await sequelize.transaction(async (transaction) => {
    await enqueue(
      (await lessonRecipients(message.lessonId, transaction)).filter(
        (id) => id !== message.senderId
      ),
      'chat_unread',
      { lessonId: message.lessonId, after: new Date(bucket * 300000).toISOString() },
      `chat:${message.lessonId}:${bucket}`,
      transaction,
      new Date((bucket + 1) * 300000)
    );
  });
};

exports.deliveryContext = async (job, user) => {
  if (!user || (!user.isActive && job.kind !== 'account_changed')) return null;
  if (job.kind.startsWith('booking_')) {
    const booking = await Booking.findByPk(job.payload.bookingId, {
      include: [
        { model: Tutor, as: 'tutor', attributes: ['userId', 'name'] },
        { model: Student, as: 'student', attributes: ['id', 'name', 'userId'] },
      ],
    });
    if (!booking) return null;
    if (job.kind === 'booking_requested') {
      if (
        booking.status !== 'pending' ||
        booking.tutor?.userId !== user.id ||
        user.role !== 'tutor'
      )
        return null;
    } else if (
      !(await studentRecipients(booking.studentId)).includes(user.id) ||
      !['student', 'parent'].includes(user.role) ||
      booking.status !== job.payload.status
    )
      return null;
    return {
      topic: `${booking.student?.name || ''} · ${booking.tutor?.name || ''}`,
      date: booking.requestedAt,
      path: '/bookings',
      action: booking.status,
    };
  }
  if (job.payload.lessonId) {
    let access;
    try {
      access = await require('./lessonAccess').lessonAccess(user, job.payload.lessonId);
    } catch (error) {
      if ([403, 404].includes(error.status)) return null;
      throw error;
    }
    const lesson = await Lesson.findByPk(job.payload.lessonId, {
      attributes: ['id', 'topic', 'scheduledAt'],
    });
    if (!lesson || !access) return null;
    if (job.kind === 'chat_unread') {
      const unread = await require('../mongo').ChatMessage.countDocuments({
        lessonId: lesson.id,
        senderId: { $ne: user.id },
        'readBy.userId': { $ne: user.id },
        createdAt: { $gte: new Date(job.payload.after) },
      });
      if (!unread) return null;
    }
    return {
      topic: lesson.topic,
      date: lesson.scheduledAt,
      path: `/lessons/${lesson.id}`,
      action: job.payload.action,
    };
  }
  return { path: '/profile', action: job.payload.action };
};

exports.retry = async (id) => {
  const job = await EmailOutbox.findByPk(id);
  if (!job) throw require('./auth').fail('Notification not found', 404);
  if (!['failed', 'pending'].includes(job.status))
    throw require('./auth').fail('Notification cannot be retried', 409);
  await job.update({ status: 'pending', attempts: 0, lastError: null, nextAttemptAt: new Date() });
};
