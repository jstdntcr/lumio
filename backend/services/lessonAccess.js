'use strict';

const { Lesson, Tutor, Student } = require('../models');
const { fail } = require('./auth');

exports.lessonAccess = async (user, lessonId, write = false) => {
  const lesson = await Lesson.findByPk(lessonId);

  if (!lesson) throw fail('Lesson not found', 404);

  if (user.role === 'admin' && !write) return lesson;

  if (user.role === 'tutor') {
    const tutor = await Tutor.findOne({
      where: { id: lesson.tutorId, userId: user.id },
    });

    if (tutor) return lesson;
  }

  if (user.role === 'student') {
    const student = await Student.findOne({ where: { userId: user.id } });

    if (student && (await lesson.hasStudent(student.id))) return lesson;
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
