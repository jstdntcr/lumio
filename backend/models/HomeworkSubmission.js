'use strict';

module.exports = (sequelize, S) =>
  sequelize.define(
    'HomeworkSubmission',
    {
      lessonId: { type: S.INTEGER, allowNull: false },
      studentUserId: { type: S.INTEGER, allowNull: false },
      fileName: { type: S.STRING, allowNull: false },
      mimeType: { type: S.STRING, allowNull: false },
      storageKey: { type: S.STRING, allowNull: false },
      feedback: S.TEXT,
      reviewStatus: S.STRING(16),
      reviewedAt: S.DATE,
    },
    { updatedAt: false }
  );
