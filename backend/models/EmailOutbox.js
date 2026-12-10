'use strict';

module.exports = (sequelize, D) =>
  sequelize.define('EmailOutbox', {
    recipientId: D.INTEGER,
    pendingRegistrationId: D.UUID,
    eventKey: { type: D.STRING, allowNull: false },
    kind: { type: D.STRING(64), allowNull: false },
    payload: { type: D.JSONB, allowNull: false },
    status: { type: D.STRING(16), allowNull: false, defaultValue: 'pending' },
    attempts: { type: D.INTEGER, allowNull: false, defaultValue: 0 },
    nextAttemptAt: { type: D.DATE, allowNull: false, defaultValue: D.NOW },
    sentAt: D.DATE,
    lastError: D.STRING(64),
  });
