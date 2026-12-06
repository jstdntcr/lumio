'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      await q.addColumn('Users', 'name', { type: S.STRING, allowNull: true }, { transaction });
      await q.addColumn(
        'Users',
        'isActive',
        { type: S.BOOLEAN, allowNull: false, defaultValue: true },
        { transaction }
      );
      await q.addColumn(
        'Users',
        'tokenVersion',
        { type: S.INTEGER, allowNull: false, defaultValue: 0 },
        { transaction }
      );
      // Invalidate legacy plaintext refresh tokens.
      await q.sequelize.query('UPDATE "Users" SET "refreshToken" = NULL', {
        transaction,
      });
      await q.sequelize.query(
        'CREATE UNIQUE INDEX "users_email_lower_unique" ON "Users" (lower(email))',
        { transaction }
      );
    });
  },
  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.sequelize.query('DROP INDEX "users_email_lower_unique"', {
        transaction,
      });

      for (const column of ['name', 'isActive', 'tokenVersion'])
        await q.removeColumn('Users', column, { transaction });
    });
  },
};
