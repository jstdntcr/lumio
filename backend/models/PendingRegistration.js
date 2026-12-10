'use strict';

module.exports = (sequelize, D) =>
  sequelize.define(
    'PendingRegistration',
    {
      id: { type: D.UUID, primaryKey: true },
      email: { type: D.STRING, allowNull: false, unique: true },
      data: { type: D.JSONB, allowNull: false },
      nonce: { type: D.UUID, allowNull: false },
      sendCount: { type: D.INTEGER, allowNull: false },
      windowStartedAt: { type: D.DATE, allowNull: false },
      sentAt: { type: D.DATE, allowNull: false },
      expiresAt: { type: D.DATE, allowNull: false },
    },
    { timestamps: false }
  );
