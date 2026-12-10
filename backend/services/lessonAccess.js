'use strict';

const { Lesson, Tutor, Student } = require('../models');
const { fail } = require('./auth');

exports.lessonAccess = async (user, lessonId, write = false, transaction) => {
  const lesson = await Lesson.findByPk(lessonId, { transaction, lock: transaction?.LOCK.UPDATE });

  if (!lesson) throw fail('Lesson not found', 404);

  if (user.role === 'admin' && !write) return lesson;

  if (user.role === 'tutor') {
    const tutor = await Tutor.findOne({
      where: { id: lesson.tutorId, userId: user.id },
      transaction,
    });

    if (tutor) return lesson;
  }

  if (user.role === 'student') {
    const student = await Student.findOne({ where: { userId: user.id }, transaction });

    if (student && (await lesson.hasStudent(student.id, { transaction }))) return lesson;
  }

  if (user.role === 'parent' && !write) {
    const children = await user.getChildren({ attributes: ['id'] });

    if (
      (
        await lesson.getStudents({
          where: { id: children.map((s) => s.id) },
          attributes: ['id'],
        })
      ).length
    )
      return lesson;
  }

  throw fail('Forbidden', 403);
};
