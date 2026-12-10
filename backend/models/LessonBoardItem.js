'use strict';

module.exports = (sequelize, S) =>
  sequelize.define(
    'LessonBoardItem',
    {
      lessonId: { type: S.INTEGER, allowNull: false },
      authorId: S.INTEGER,
      kind: { type: S.STRING(8), allowNull: false },
      content: { type: S.JSONB, allowNull: false },
      image: S.BLOB,
    },
    { timestamps: false }
  );
