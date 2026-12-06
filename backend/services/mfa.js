'use strict';

const {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
  timingSafeEqual,
} = require('node:crypto');
const OTPAuth = require('otpauth');
const QRCode = require('qrcode');
const { User, sequelize } = require('../models');
const policy = require('../config/mfa');
const { authError: fail } = require('./errors');
const hash = (value) => createHash('sha256').update(value).digest('hex');

function encrypt(secret, id) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', policy.encryptionKey(), iv);

  cipher.setAAD(Buffer.from(String(id)));

  const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);

  return [iv, cipher.getAuthTag(), encrypted].map((value) => value.toString('base64url')).join('.');
}

function decrypt(secret, id) {
  try {
    const [iv, tag, data] = secret.split('.').map((value) => Buffer.from(value, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', policy.encryptionKey(), iv);

    decipher.setAAD(Buffer.from(String(id)));
    decipher.setAuthTag(tag);

    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    throw fail('Authenticator storage unavailable', 503);
  }
}

function totp(secret, email) {
  return new OTPAuth.TOTP({
    issuer: 'Lumio',
    label: email,
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

function counter(secret, code, email, now = Date.now()) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;

  const delta = totp(secret, email).validate({
    token: code,
    window: 1,
    timestamp: now,
  });

  return delta === null ? null : Math.floor(now / 30000) + delta;
}

function codes() {
  return Array.from({ length: 8 }, () => randomBytes(8).toString('hex').match(/.{4}/g).join('-'));
}

function locked(user) {
  if (user.mfaLockedUntil && new Date(user.mfaLockedUntil) > new Date())
    throw fail('Too many authenticator attempts; retry later', 429);
}

async function challengeFor(user, transaction) {
  locked(user);

  const challengeToken = randomBytes(32).toString('base64url');

  await user.update(
    {
      mfaChallengeHash: hash(challengeToken),
      mfaChallengeExpiresAt: new Date(Date.now() + 300000),
      mfaPendingSecret: null,
    },
    { transaction }
  );

  return {
    mfaRequired: true,
    challengeToken,
    setupRequired: !user.mfaEnabled,
    expiresIn: 300,
  };
}

async function begin(userId) {
  return sequelize.transaction(async (transaction) => {
    const user = await User.scope('withSecrets').findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!user?.isActive) throw fail('Account unavailable');

    if (!policy.required(user.role)) throw fail('Authenticator is not required for this role', 400);

    return challengeFor(user, transaction);
  });
}

async function challengeUser(token, transaction) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token))
    throw fail('Invalid or expired authenticator challenge');

  const user = await User.scope('withSecrets').findOne({
    where: { mfaChallengeHash: hash(token) },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (
    !user?.isActive ||
    !policy.required(user.role) ||
    !user.mfaChallengeExpiresAt ||
    new Date(user.mfaChallengeExpiresAt) <= new Date()
  )
    throw fail('Invalid or expired authenticator challenge');

  locked(user);

  return user;
}

async function setup(token) {
  const result = await sequelize.transaction(async (transaction) => {
    const user = await challengeUser(token, transaction);

    if (user.mfaEnabled) throw fail('Authenticator is already configured', 400);

    const secret = user.mfaPendingSecret
      ? decrypt(user.mfaPendingSecret, user.id)
      : new OTPAuth.Secret({ size: 20 }).base32;

    if (!user.mfaPendingSecret)
      await user.update({ mfaPendingSecret: encrypt(secret, user.id) }, { transaction });

    return { secret, otpauthUrl: totp(secret, user.email).toString() };
  });

  return {
    ...result,
    qrCode: await QRCode.toDataURL(result.otpauthUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
    }),
  };
}

async function failed(user, transaction) {
  const failures = user.mfaFailures + 1;

  await user.update(
    {
      mfaFailures: failures,
      mfaLockedUntil: failures >= 5 ? new Date(Date.now() + 600000) : null,
    },
    { transaction }
  );

  return {
    error: fail(
      failures >= 5
        ? 'Too many authenticator attempts; retry later'
        : 'Invalid or already used authenticator code',
      failures >= 5 ? 429 : 422
    ),
  };
}

const consumed = {
  mfaChallengeHash: null,
  mfaChallengeExpiresAt: null,
  mfaPendingSecret: null,
  mfaFailures: 0,
  mfaLockedUntil: null,
};

async function verify(token, code) {
  const result = await sequelize.transaction(async (transaction) => {
    const user = await challengeUser(token, transaction);
    const setupRequired = !user.mfaEnabled;
    const stored = setupRequired ? user.mfaPendingSecret : user.mfaSecret;

    if (!stored) throw fail('Configure your authenticator first', 400);

    const step = counter(decrypt(stored, user.id), code, user.email);

    if (
      step === null ||
      (!setupRequired && user.mfaLastCounter !== null && step <= Number(user.mfaLastCounter))
    )
      return failed(user, transaction);

    const recoveryCodes = setupRequired ? codes() : undefined;

    await user.update(
      {
        ...consumed,
        mfaEnabled: true,
        mfaSecret: stored,
        mfaLastCounter: step,
        ...(recoveryCodes ? { mfaRecoveryCodes: recoveryCodes.map(hash) } : {}),
      },
      { transaction }
    );

    if (setupRequired)
      await require('./notifications').accountChanged(
        user.id,
        'mfa_enabled',
        +user.updatedAt,
        transaction
      );
    const session = await require('./auth').loginSession(user.id, {
      transaction,
      mfaVerified: true,
    });

    return { ...session, ...(recoveryCodes ? { recoveryCodes } : {}) };
  });

  if (result.error) throw result.error;

  return result;
}

async function recover(token, code) {
  const result = await sequelize.transaction(async (transaction) => {
    const user = await challengeUser(token, transaction);

    if (!user.mfaEnabled) throw fail('Configure your authenticator first', 400);

    const value = typeof code === 'string' ? code.replace(/[\s-]/g, '').toLowerCase() : '';
    const digest = hash(/^[a-f\d]{16}$/.test(value) ? value.match(/.{4}/g).join('-') : 'invalid');

    if (
      !user.mfaRecoveryCodes.some(
        (item) =>
          item.length === digest.length && timingSafeEqual(Buffer.from(item), Buffer.from(digest))
      )
    )
      return failed(user, transaction);
    // A recovery code and the preceding password/Google check authorize re-enrolment, not a partial session.
    await user.update(
      {
        ...consumed,
        mfaEnabled: false,
        mfaSecret: null,
        mfaLastCounter: null,
        mfaRecoveryCodes: [],
        refreshToken: null,
        tokenVersion: user.tokenVersion + 1,
      },
      { transaction }
    );

    return challengeFor(user, transaction);
  });

  if (result.error) throw result.error;

  return result;
}

async function regenerate(userId, code) {
  const result = await sequelize.transaction(async (transaction) => {
    const user = await User.scope('withSecrets').findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!user?.isActive || !policy.required(user.role) || !user.mfaEnabled)
      throw fail('Authenticator is not configured', 400);

    locked(user);

    const step = counter(decrypt(user.mfaSecret, user.id), code, user.email);

    if (step === null || (user.mfaLastCounter !== null && step <= Number(user.mfaLastCounter)))
      return failed(user, transaction);

    const recoveryCodes = codes();

    await user.update(
      {
        mfaRecoveryCodes: recoveryCodes.map(hash),
        mfaLastCounter: step,
        mfaFailures: 0,
        mfaLockedUntil: null,
      },
      { transaction }
    );

    await require('./notifications').accountChanged(
      user.id,
      'recovery_updated',
      +user.updatedAt,
      transaction
    );
    return { recoveryCodes };
  });

  if (result.error) throw result.error;

  return result;
}

async function login(userId) {
  const user = await User.findByPk(userId);

  return policy.required(user?.role) ? begin(userId) : require('./auth').loginSession(userId);
}

module.exports = { login, begin, setup, verify, recover, regenerate, counter };
