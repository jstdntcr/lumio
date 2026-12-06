'use strict';

const jwt = require('jsonwebtoken');
const { randomUUID, createHash } = require('node:crypto');
const { User, sequelize } = require('../models');
const config = require('../config/auth');
const mfa = require('../config/mfa');
const { authError: fail } = require('./errors');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const verify = (token, refresh = false) => {
  const c = config();

  try {
    const payload = jwt.verify(token, refresh ? c.refreshSecret : c.secret, {
      algorithms: ['HS256'],
      issuer: 'lumio',
      audience: refresh ? 'lumio-refresh' : 'lumio-api',
    });

    if (payload.type !== (refresh ? 'refresh' : 'access') || !/^\d+$/.test(payload.sub))
      throw Error();

    return payload;
  } catch {
    throw fail('Invalid or expired token');
  }
};

async function authenticateToken(token) {
  const claims = verify(token);
  const user = await User.findByPk(claims.sub, {
    attributes: [
      'id',
      'email',
      'name',
      'avatarUrl',
      'role',
      'locale',
      'currency',
      'isActive',
      'tokenVersion',
      'mfaEnabled',
    ],
  });

  if (
    !user ||
    !user.isActive ||
    user.tokenVersion !== claims.ver ||
    (mfa.required(user.role) && (claims.mfa !== true || !user.mfaEnabled))
  )
    throw fail('Session expired');

  return { user, claims };
}

const safeUser = (user) => {
  const { id, email, name, avatarUrl, role, locale, currency } = user;

  return {
    id,
    email,
    name,
    avatarUrl,
    role,
    locale,
    currency,
    mfaEnabled: !!user.mfaEnabled,
    mfaRequired: mfa.required(role),
  };
};

async function issue(user, transaction, mfaVerified = false) {
  const c = config();
  const payload = { ver: user.tokenVersion, type: 'access', mfa: mfaVerified };
  const options = {
    algorithm: 'HS256',
    issuer: 'lumio',
    subject: String(user.id),
  };
  const accessToken = jwt.sign(payload, c.secret, {
    ...options,
    audience: 'lumio-api',
    expiresIn: c.accessTTL,
  });
  const refreshToken = jwt.sign(
    { ver: user.tokenVersion, type: 'refresh', mfa: mfaVerified },
    c.refreshSecret,
    {
      ...options,
      audience: 'lumio-refresh',
      expiresIn: c.refreshTTL,
      jwtid: randomUUID(),
    }
  );

  await user.update({ refreshToken: digest(refreshToken) }, { transaction });

  return {
    accessToken,
    refreshToken,
    expiresIn: jwt.decode(accessToken).exp - jwt.decode(accessToken).iat,
    refreshExpiresAt: jwt.decode(refreshToken).exp,
    user: safeUser(user),
  };
}

async function loginSession(userId, { transaction, mfaVerified = false } = {}) {
  const create = async (tx) => {
    const user = await User.scope('withSecrets').findByPk(userId, {
      transaction: tx,
      lock: tx.LOCK.UPDATE,
    });

    if (!user || !user.isActive) throw fail('Account unavailable');

    if (mfa.required(user.role) && (!mfaVerified || !user.mfaEnabled))
      throw fail('Authenticator verification required', 403);

    await user.increment('tokenVersion', { transaction: tx });
    await user.reload({ transaction: tx });

    return issue(user, tx, mfaVerified);
  };

  return transaction ? create(transaction) : sequelize.transaction(create);
}

async function rotate(token) {
  const claims = verify(token, true);

  return sequelize.transaction(async (transaction) => {
    const user = await User.scope('withSecrets').findByPk(claims.sub, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (
      !user ||
      !user.isActive ||
      user.tokenVersion !== claims.ver ||
      user.refreshToken !== digest(token) ||
      (mfa.required(user.role) && (claims.mfa !== true || !user.mfaEnabled))
    )
      throw fail('Invalid refresh token');

    return issue(user, transaction, !!claims.mfa);
  });
}

async function revoke(token) {
  let claims;

  try {
    claims = verify(token, true);
  } catch {
    return;
  }

  await sequelize.transaction(async (transaction) => {
    const user = await User.scope('withSecrets').findByPk(claims.sub, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (user && user.refreshToken === digest(token))
      await user.update(
        { refreshToken: null, tokenVersion: user.tokenVersion + 1 },
        { transaction }
      );
  });
}

module.exports = {
  fail,
  verify,
  authenticateToken,
  safeUser,
  loginSession,
  rotate,
  revoke,
};
