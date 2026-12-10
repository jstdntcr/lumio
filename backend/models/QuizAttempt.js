'use strict';

module.exports = (sequelize, S) =>
  sequelize.define(
    'QuizAttempt',
    {
      quizId: { type: S.INTEGER, allowNull: false },
      studentUserId: { type: S.INTEGER, allowNull: false },
      answers: { type: S.JSONB, allowNull: false },
      score: { type: S.INTEGER, allowNull: false },
      textMarks: S.JSONB,
      feedback: S.TEXT,
      reviewedAt: S.DATE,
    },
    { updatedAt: false }
  );
