'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
      const ref = (model, onDelete = 'CASCADE') => ({
        type: S.INTEGER,
        allowNull: onDelete === 'SET NULL',
        references: { model, key: 'id' },
        onDelete,
      });
      const createdAt = { type: S.DATE, allowNull: false, defaultValue: S.fn('NOW') };

      await q.createTable(
        'HomeworkSubmissions',
        {
          id,
          lessonId: ref('Lessons'),
          studentUserId: ref('Users'),
          fileName: { type: S.STRING, allowNull: false },
          mimeType: { type: S.STRING, allowNull: false },
          storageKey: { type: S.STRING, allowNull: false, unique: true },
          feedback: { type: S.TEXT, allowNull: true },
          reviewStatus: { type: S.STRING(16), allowNull: true },
          reviewedAt: { type: S.DATE, allowNull: true },
          createdAt,
        },
        { transaction }
      );
      await q.addIndex('HomeworkSubmissions', ['lessonId', 'studentUserId'], { transaction });

      await q.createTable(
        'LessonBoardItems',
        {
          id,
          lessonId: ref('Lessons'),
          authorId: ref('Users', 'SET NULL'),
          kind: { type: S.STRING(8), allowNull: false },
          content: { type: S.JSONB, allowNull: false },
          image: { type: S.BLOB, allowNull: true },
        },
        { transaction }
      );
      await q.addIndex('LessonBoardItems', ['lessonId', 'id'], { transaction });
    });
  },

  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.dropTable('LessonBoardItems', { transaction });
      await q.dropTable('HomeworkSubmissions', { transaction });
    });
  },
};
