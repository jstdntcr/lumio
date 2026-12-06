'use strict';

const jwt = require('jsonwebtoken');
const { randomBytes, createHash } = require('node:crypto');
const { User, sequelize } = require('../models');
const google = require('../services/google');
const auth = require('../services/auth');
const mfa = require('../services/mfa');
const cookies = require('../services/cookies');
const config = require('../config/auth');
const cookieOptions = () => ({
  ...cookies.options(),
  path: '/api/auth/google',
  maxAge: 600000,
});
const resultOptions = () => ({
  ...cookies.options(),
  path: '/api/auth/google/complete',
  maxAge: 300000,
});
const safeReturn = (value) =>
  typeof value === 'string' &&
  value.startsWith('/') &&
  !value.startsWith('//') &&
  !/[\\\r\n]/.test(value) &&
  !/^\/(login|register|auth)(\/|\?|#|$)/.test(value)
    ? value
    : '/dashboard';

function clientCallback(tabId) {
  const url = new URL('/auth/callback', process.env.CLIENT_URL || 'http://localhost:5173');

  if (tabId) url.hash = new URLSearchParams({ tab: tabId }).toString();

  return url.href;
}

function browserResult(res, result) {
  res.cookie(
    cookies.name(res, 'lumio_oauth_result'),
    jwt.sign(result, config().secret, {
      algorithm: 'HS256',
      audience: 'lumio-oauth-result',
      issuer: 'lumio',
      expiresIn: '5m',
    }),
    resultOptions()
  );

  return res.redirect(clientCallback(res.locals.authTab));
}

exports.config = (_req, res) => {
  const googleAvailable = !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_CALLBACK_URL
  );
  let googleStartUrl = null;

  if (googleAvailable)
    try {
      const url = new URL('/api/auth/google', process.env.GOOGLE_CALLBACK_URL);

      if (['http:', 'https:'].includes(url.protocol)) googleStartUrl = url.href;
    } catch {}

  res.json({
    googleAvailable: googleAvailable && !!googleStartUrl,
    googleStartUrl,
    mfaRoles: require('../config/mfa').roles,
  });
};

exports.start = (req, res, next) => {
  try {
    const role = req.query.role || 'student';

    if (!['student', 'tutor', 'parent'].includes(role)) throw auth.fail('Invalid role', 400);

    const locale = ['ru', 'en', 'be'].includes(req.query.locale) ? req.query.locale : 'ru';
    const currency = ['BYN', 'USD', 'RUB', 'EUR'].includes(req.query.currency)
      ? req.query.currency
      : 'BYN';
    const client = google.client();
    const state = (req.authTab ? `${req.authTab}.` : '') + randomBytes(32).toString('base64url');
    const nonce = randomBytes(32).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const token = jwt.sign(
      {
        state,
        nonce,
        verifier,
        role,
        locale,
        currency,
        tabId: req.authTab,
        browser: req.query.flow === 'browser',
        returnTo: safeReturn(req.query.returnTo),
      },
      config().secret,
      {
        algorithm: 'HS256',
        expiresIn: '10m',
        audience: 'lumio-google',
        issuer: 'lumio',
      }
    );

    res.cookie(cookies.name(res, 'lumio_oauth'), token, cookieOptions());
    res.redirect(
      client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
        state,
        nonce,
        code_challenge: createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method: 'S256',
      })
    );
  } catch (error) {
    next(error);
  }
};

exports.callback = async (req, res, next) => {
  cookies.clear(res, 'lumio_oauth', { ...cookieOptions(), maxAge: undefined });

  let state;

  try {
    try {
      state = jwt.verify(cookies.get(req, 'lumio_oauth'), config().secret, {
        algorithms: ['HS256'],
        audience: 'lumio-google',
        issuer: 'lumio',
      });
    } catch {
      throw auth.fail('Invalid OAuth state', 400);
    }

    if (
      state.tabId !== req.authTab ||
      typeof req.query.state !== 'string' ||
      state.state !== req.query.state ||
      typeof req.query.code !== 'string' ||
      req.query.error
    )
      throw auth.fail('Invalid OAuth callback', 400);

    const identity = await google.exchange(req.query.code, state.verifier);

    if (
      !identity ||
      identity.nonce !== state.nonce ||
      !identity.email_verified ||
      typeof identity.sub !== 'string' ||
      !identity.email
    )
      throw auth.fail('Invalid Google identity');

    let user = await User.scope('withSecrets').findOne({
      where: { googleId: identity.sub },
    });

    if (!user) {
      const existing = await User.findOne({
        where: sequelize.where(
          sequelize.fn('lower', sequelize.col('email')),
          identity.email.toLowerCase()
        ),
      });

      if (existing) throw auth.fail('Email already registered; sign in with your password', 409);

      user = await require('./authController').createAccount(
        {
          email: identity.email,
          name: identity.name || identity.email.split('@')[0],
          role: state.role,
          locale: state.locale,
          currency: state.currency,
        },
        identity.sub
      );
    }

    await auth.revoke(cookies.get(req, 'lumio_refresh'));

    const result = await mfa.login(user.id);

    if (!state.browser) return cookies.login(res, result);

    const tutorProfile = user.role === 'tutor' ? await user.getTutorProfile() : null;
    const returnTo = tutorProfile?.onboardingRequired ? '/profile' : state.returnTo;

    if (result.mfaRequired) {
      cookies.clear(res, 'lumio_refresh');

      return browserResult(res, { challenge: result, returnTo });
    }

    cookies.setSession(res, result);

    return browserResult(res, { userId: user.id, returnTo });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError')
      error = auth.fail('Account already exists; retry sign in', 409);
    // Browser callbacks never expose provider codes, access tokens or raw errors in a URL.
    if (state?.browser || !state) {
      return browserResult(res, {
        error:
          error.status === 409
            ? 'google_conflict'
            : error.status === 503
              ? 'google_unavailable'
              : req.query.error === 'access_denied'
                ? 'google_cancelled'
                : 'google_failed',
        returnTo: state?.returnTo || '/dashboard',
      });
    }

    next(error);
  }
};

exports.complete = async (req, res, next) => {
  cookies.clear(res, 'lumio_oauth_result', {
    ...resultOptions(),
    maxAge: undefined,
  });

  try {
    let result;

    try {
      result = jwt.verify(cookies.get(req, 'lumio_oauth_result'), config().secret, {
        algorithms: ['HS256'],
        audience: 'lumio-oauth-result',
        issuer: 'lumio',
      });
    } catch {
      throw auth.fail('OAuth result expired');
    }

    const returnTo = safeReturn(result.returnTo);

    if (result.error)
      return res.status(result.error === 'google_conflict' ? 409 : 400).json({
        error: 'Google sign-in could not be completed',
        code: result.error,
      });

    if (result.challenge) return res.status(202).json({ ...result.challenge, returnTo });

    const refresh = cookies.get(req, 'lumio_refresh');

    if (auth.verify(refresh, true).sub !== String(result.userId))
      throw auth.fail('OAuth session changed');

    cookies.send(res, { ...(await auth.rotate(refresh)), returnTo });
  } catch (error) {
    next(error);
  }
};
