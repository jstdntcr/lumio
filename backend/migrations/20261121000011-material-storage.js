'use strict';

module.exports = {
  async up(q, S) {
    await q.addColumn('Materials', 'storageKey', {
      type: S.STRING,
      allowNull: true,
      unique: true,
    });
  },
  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      const [rows] = await q.sequelize.query(
        'SELECT 1 FROM "Materials" WHERE "storageKey" IS NOT NULL LIMIT 1',
        { transaction }
      );

      if (rows.length)
        throw new Error('Managed files exist; migrate them explicitly before rollback');

      await q.removeColumn('Materials', 'storageKey', { transaction });
    });
  },
};
