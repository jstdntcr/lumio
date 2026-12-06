'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      await q.addColumn(
        'Materials',
        'uploadedBy',
        {
          type: S.INTEGER,
          allowNull: true,
          references: { model: 'Users', key: 'id' },
          onDelete: 'SET NULL',
        },
        { transaction }
      );
      await q.createTable(
        'EmailOutboxes',
        {
          id: { type: S.INTEGER, autoIncrement: true, primaryKey: true },
          recipientId: {
            type: S.INTEGER,
            allowNull: false,
            references: { model: 'Users', key: 'id' },
            onDelete: 'CASCADE',
          },
          eventKey: { type: S.STRING, allowNull: false },
          kind: { type: S.STRING(64), allowNull: false },
          payload: { type: S.JSONB, allowNull: false },
          status: { type: S.STRING(16), allowNull: false, defaultValue: 'pending' },
          attempts: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
          nextAttemptAt: { type: S.DATE, allowNull: false, defaultValue: S.fn('NOW') },
          sentAt: { type: S.DATE, allowNull: true },
          lastError: { type: S.STRING(64), allowNull: true },
          createdAt: { type: S.DATE, allowNull: false, defaultValue: S.fn('NOW') },
          updatedAt: { type: S.DATE, allowNull: false, defaultValue: S.fn('NOW') },
        },
        { transaction }
      );
      await q.addIndex('EmailOutboxes', ['recipientId', 'eventKey'], { unique: true, transaction });
      await q.addIndex('EmailOutboxes', ['status', 'nextAttemptAt'], { transaction });
      await q.addIndex('Materials', ['uploadedBy'], { transaction });
    });
  },
  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.dropTable('EmailOutboxes', { transaction });
      await q.removeColumn('Materials', 'uploadedBy', { transaction });
    });
  },
};
