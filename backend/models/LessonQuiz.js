'use strict';

module.exports = (sequelize, S) =>
  sequelize.define(
    'LessonQuiz',
    {
      lessonId: { type: S.INTEGER, allowNull: false },
      title: { type: S.STRING, allowNull: false },
      questions: { type: S.JSONB, allowNull: false },
    },
    { updatedAt: false }
  );
