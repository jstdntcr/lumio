'use strict';

const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/authController');
const google = require('../controllers/googleController');
const { authenticate } = require('../middleware/auth');
const { origin } = require('../services/cookies');
const limit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts' },
});

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.use(require('../services/cookies').context);

router.post('/register', origin, limit, c.register);

router.post('/register/confirm', origin, limit, c.confirmRegistration);

router.post('/login', origin, limit, c.login);

router.post('/refresh', origin, c.refresh);

router.post('/logout', origin, c.logout);

router.get('/me', authenticate, c.me);

const mfa = require('../controllers/mfaController');
const mfaLimit = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many authenticator attempts' },
});

router.post('/mfa/setup', origin, mfaLimit, mfa.setup);

router.post('/mfa/verify', origin, mfaLimit, mfa.verify);

router.post('/mfa/recover', origin, mfaLimit, mfa.recover);

router.post('/mfa/recovery-codes', authenticate, origin, mfaLimit, mfa.regenerate);

router.get('/config', google.config);

router.post('/google/complete', origin, limit, google.complete);

router.get('/google', limit, google.start);

router.get('/google/callback', limit, google.callback);

module.exports = router;
