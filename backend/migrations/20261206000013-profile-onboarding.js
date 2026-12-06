'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      await q.changeColumn('Students', 'goal', { type: S.TEXT, allowNull: true }, { transaction });
      await q.addColumn(
        'Tutors',
        'onboardingRequired',
        { type: S.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction }
      );
    });
  },
  async down(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const [rows] = await q.sequelize.query(
        'SELECT id FROM "Students" WHERE length(goal) > 255 LIMIT 1',
        { transaction }
      );

      if (rows.length)
        throw new Error('Shorten long student goals before rolling back their storage');

      await q.changeColumn(
        'Students',
        'goal',
        { type: S.STRING, allowNull: true },
        { transaction }
      );
      await q.removeColumn('Tutors', 'onboardingRequired', { transaction });
    });
  },
};
