'use strict';
const jwt = require('jsonwebtoken');
const { randomBytes, createHash } = require('node:crypto');
const { User, sequelize } = require('../models');
const google = require('../services/google');
const auth = require('../services/auth');
const cookies = require('../services/cookies');
const config = require('../config/auth');
const cookieOptions = () => ({ ...cookies.options(), path: '/api/auth/google', maxAge: 600000 });
exports.start = (req, res, next) => {
  try {
    const role = req.query.role || 'student';
    if (!['student','tutor','parent'].includes(role)) throw auth.fail('Invalid role', 400);
    const client = google.client();
    const state = randomBytes(32).toString('base64url'), nonce = randomBytes(32).toString('base64url'), verifier = randomBytes(32).toString('base64url');
    const token = jwt.sign({ state, nonce, verifier, role }, config().secret, { algorithm: 'HS256', expiresIn: '10m', audience: 'lumio-google', issuer: 'lumio' });
    res.cookie('lumio_oauth', token, cookieOptions());
    res.redirect(client.generateAuthUrl({ scope: ['openid','email','profile'], state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256' }));
  } catch (e) { next(e); }
};
exports.callback = async (req, res, next) => {
  res.clearCookie('lumio_oauth', { ...cookieOptions(), maxAge: undefined });
  try {
    let state;
    try { state = jwt.verify(cookies.get(req, 'lumio_oauth'), config().secret, { algorithms: ['HS256'], audience: 'lumio-google', issuer: 'lumio' }); } catch { throw auth.fail('Invalid OAuth state', 400); }
    if (typeof req.query.state !== 'string' || state.state !== req.query.state || typeof req.query.code !== 'string' || req.query.error) throw auth.fail('Invalid OAuth callback', 400);
    const identity = await google.exchange(req.query.code, state.verifier);
    if (!identity || identity.nonce !== state.nonce || !identity.email_verified || typeof identity.sub !== 'string' || !identity.email) throw auth.fail('Invalid Google identity');
    let user = await User.scope('withSecrets').findOne({ where: { googleId: identity.sub } });
    if (!user) {
      const existing = await User.findOne({ where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), identity.email.toLowerCase()) });
      if (existing) throw auth.fail('Email already registered; sign in with your password', 409);
      user = await require('./authController').createAccount({ email: identity.email, name: identity.name || identity.email.split('@')[0], role: state.role }, identity.sub);
    }
    cookies.send(res, await auth.loginSession(user.id));
  } catch (e) { if (e.name === 'SequelizeUniqueConstraintError') e = auth.fail('Account already exists; retry sign in', 409); next(e); }
};
