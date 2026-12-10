'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      await q.createTable(
        'PendingRegistrations',
        {
          id: { type: S.UUID, primaryKey: true },
          email: { type: S.STRING, allowNull: false, unique: true },
          data: { type: S.JSONB, allowNull: false },
          nonce: { type: S.UUID, allowNull: false },
          sendCount: { type: S.INTEGER, allowNull: false },
          windowStartedAt: { type: S.DATE, allowNull: false },
          sentAt: { type: S.DATE, allowNull: false },
          expiresAt: { type: S.DATE, allowNull: false },
        },
        { transaction }
      );
      await q.addIndex('PendingRegistrations', ['expiresAt'], { transaction });
      await q.addColumn(
        'EmailOutboxes',
        'pendingRegistrationId',
        {
          type: S.UUID,
          references: { model: 'PendingRegistrations', key: 'id' },
          onDelete: 'CASCADE',
        },
        { transaction }
      );
      await q.addIndex('EmailOutboxes', ['pendingRegistrationId'], { transaction });
      await q.sequelize.query(
        'ALTER TABLE "EmailOutboxes" ALTER COLUMN "recipientId" DROP NOT NULL, ADD CONSTRAINT email_outbox_one_recipient CHECK (num_nonnulls("recipientId", "pendingRegistrationId") = 1)',
        { transaction }
      );
    });
  },

  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      await q.bulkDelete('EmailOutboxes', { recipientId: null }, { transaction });
      await q.sequelize.query(
        'ALTER TABLE "EmailOutboxes" DROP CONSTRAINT email_outbox_one_recipient, ALTER COLUMN "recipientId" SET NOT NULL',
        { transaction }
      );
      await q.removeColumn('EmailOutboxes', 'pendingRegistrationId', { transaction });
      await q.dropTable('PendingRegistrations', { transaction });
    });
  },
};
