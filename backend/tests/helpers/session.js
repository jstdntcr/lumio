'use strict';
// SQL fixtures are privileged test setup. Production callers must use the HTTP first-factor/MFA flow.
const OTPAuth = require('otpauth');

exports.loginSession = async (userId) => {
  if (process.env.NODE_ENV !== 'test')
    throw new Error('Test session helper cannot run outside tests');

  process.env.MFA_ENCRYPTION_KEY ||= '1234567890abcdef'.repeat(4);

  const { User } = require('../../models');
  const auth = require('../../services/auth');
  const mfa = require('../../services/mfa');
  const user = await User.scope('withSecrets').findByPk(userId);

  if (!require('../../config/mfa').required(user.role)) return auth.loginSession(userId);

  await user.update({
    mfaEnabled: false,
    mfaSecret: null,
    mfaLastCounter: null,
    mfaRecoveryCodes: [],
    mfaFailures: 0,
    mfaLockedUntil: null,
  });

  const challenge = await mfa.begin(userId);
  const setup = await mfa.setup(challenge.challengeToken);

  return mfa.verify(
    challenge.challengeToken,
    new OTPAuth.TOTP({
      secret: OTPAuth.Secret.fromBase32(setup.secret),
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
    }).generate()
  );
};
