'use strict';

module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async (transaction) => {
      const fields = {
        mfaEnabled: { type: S.BOOLEAN, allowNull: false, defaultValue: false },
        mfaSecret: { type: S.TEXT, allowNull: true },
        mfaPendingSecret: { type: S.TEXT, allowNull: true },
        mfaChallengeHash: { type: S.STRING(64), allowNull: true },
        mfaChallengeExpiresAt: { type: S.DATE, allowNull: true },
        mfaFailures: { type: S.INTEGER, allowNull: false, defaultValue: 0 },
        mfaLockedUntil: { type: S.DATE, allowNull: true },
        mfaLastCounter: { type: S.BIGINT, allowNull: true },
        mfaRecoveryCodes: { type: S.JSONB, allowNull: false, defaultValue: [] },
      };

      for (const [name, definition] of Object.entries(fields))
        await q.addColumn('Users', name, definition, { transaction });

      await q.addIndex('Users', ['mfaChallengeHash'], {
        name: 'users_mfa_challenge_unique',
        unique: true,
        transaction,
      });
      await q.sequelize.query(
        `UPDATE "Users" SET "tokenVersion"="tokenVersion"+1,"refreshToken"=NULL WHERE role IN ('admin','tutor')`,
        { transaction }
      );
    });
  },
  async down(q) {
    await q.sequelize.transaction(async (transaction) => {
      const [rows] = await q.sequelize.query(
        'SELECT id FROM "Users" WHERE "mfaEnabled"=true LIMIT 1',
        { transaction }
      );

      if (rows.length)
        throw new Error(
          'Back up and explicitly reset enrolled MFA accounts before removing MFA storage'
        );

      await q.removeIndex('Users', 'users_mfa_challenge_unique', {
        transaction,
      });

      for (const field of [
        'mfaEnabled',
        'mfaSecret',
        'mfaPendingSecret',
        'mfaChallengeHash',
        'mfaChallengeExpiresAt',
        'mfaFailures',
        'mfaLockedUntil',
        'mfaLastCounter',
        'mfaRecoveryCodes',
      ])
        await q.removeColumn('Users', field, { transaction });
    });
  },
};
