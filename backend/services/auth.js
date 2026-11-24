'use strict';
const jwt = require('jsonwebtoken');
const { randomUUID, createHash } = require('node:crypto');
const { User, sequelize } = require('../models');
const config = require('../config/auth');
const fail = (message, status = 401) => Object.assign(new Error(message), { status });
const digest = value => createHash('sha256').update(value).digest('hex');
const verify = (token, refresh = false) => {
  const c = config();
  try {
    const payload = jwt.verify(token, refresh ? c.refreshSecret : c.secret, { algorithms: ['HS256'], issuer: 'lumio', audience: refresh ? 'lumio-refresh' : 'lumio-api' });
    if (payload.type !== (refresh ? 'refresh' : 'access') || !/^\d+$/.test(payload.sub)) throw Error();
    return payload;
  } catch { throw fail('Invalid or expired token'); }
};
async function authenticateToken(token) {
  const claims = verify(token);
  const user = await User.findByPk(claims.sub, { attributes: ['id','email','name','avatarUrl','role','locale','currency','isActive','tokenVersion'] });
  if (!user || !user.isActive || user.tokenVersion !== claims.ver) throw fail('Session expired');
  return { user, claims };
}
const safeUser = user => {
  const { id, email, name, avatarUrl, role, locale, currency } = user;
  return { id, email, name, avatarUrl, role, locale, currency };
};
async function issue(user, transaction) {
  const c = config();
  const payload = { ver: user.tokenVersion, type: 'access' };
  const options = { algorithm: 'HS256', issuer: 'lumio', subject: String(user.id) };
  const accessToken = jwt.sign(payload, c.secret, { ...options, audience: 'lumio-api', expiresIn: c.accessTTL });
  const refreshToken = jwt.sign({ ver: user.tokenVersion, type: 'refresh' }, c.refreshSecret, { ...options, audience: 'lumio-refresh', expiresIn: c.refreshTTL, jwtid: randomUUID() });
  await user.update({ refreshToken: digest(refreshToken) }, { transaction });
  return { accessToken, refreshToken, expiresIn: jwt.decode(accessToken).exp - jwt.decode(accessToken).iat, refreshExpiresAt: jwt.decode(refreshToken).exp, user: safeUser(user) };
}
async function loginSession(userId) {
  return sequelize.transaction(async transaction => {
    const user = await User.scope('withSecrets').findByPk(userId, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || !user.isActive) throw fail('Account unavailable');
    await user.increment('tokenVersion', { transaction });
    await user.reload({ transaction });
    return issue(user, transaction);
  });
}
async function rotate(token) {
  const claims = verify(token, true);
  return sequelize.transaction(async transaction => {
    const user = await User.scope('withSecrets').findByPk(claims.sub, { transaction, lock: transaction.LOCK.UPDATE });
    if (!user || !user.isActive || user.tokenVersion !== claims.ver || user.refreshToken !== digest(token)) throw fail('Invalid refresh token');
    return issue(user, transaction);
  });
}
async function revoke(token) {
  let claims;
  try { claims = verify(token, true); } catch { return; }
  await sequelize.transaction(async transaction => {
    const user = await User.scope('withSecrets').findByPk(claims.sub, { transaction, lock: transaction.LOCK.UPDATE });
    if (user && user.refreshToken === digest(token)) await user.update({ refreshToken: null, tokenVersion: user.tokenVersion + 1 }, { transaction });
  });
}
module.exports = { fail, verify, authenticateToken, safeUser, loginSession, rotate, revoke };
