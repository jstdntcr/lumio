'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const id = { type: S.INTEGER, autoIncrement: true, primaryKey: true };
      const ref = (model) => ({
        type: S.INTEGER,
        allowNull: false,
        references: { model, key: 'id' },
        onDelete: 'CASCADE',
      });
      const createdAt = { type: S.DATE, allowNull: false, defaultValue: S.fn('NOW') };

      await q.createTable(
        'LessonQuizzes',
        {
          id,
          lessonId: ref('Lessons'),
          title: { type: S.STRING, allowNull: false },
          questions: { type: S.JSONB, allowNull: false },
          createdAt,
        },
        { transaction }
      );
      await q.addIndex('LessonQuizzes', ['lessonId'], { transaction });

      await q.createTable(
        'QuizAttempts',
        {
          id,
          quizId: ref('LessonQuizzes'),
          studentUserId: ref('Users'),
          answers: { type: S.JSONB, allowNull: false },
          score: { type: S.INTEGER, allowNull: false },
          feedback: { type: S.TEXT, allowNull: true },
          reviewedAt: { type: S.DATE, allowNull: true },
          createdAt,
        },
        { transaction }
      );
      await q.addIndex('QuizAttempts', ['quizId', 'studentUserId'], { unique: true, transaction });
    });
  },

  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.dropTable('QuizAttempts', { transaction });
      await q.dropTable('LessonQuizzes', { transaction });
    });
  },
};
