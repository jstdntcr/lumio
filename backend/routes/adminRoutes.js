'use strict';

const router = require('express').Router();
const { authenticate, roles } = require('../middleware/auth');
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/adminController');

router.use(authenticate, roles('admin'), (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/users', c.users);

router.get('/subjects', c.subjects);

router.get('/lessons', c.lessons);

router.get('/stats', c.stats);

router.use(
  require('../services/cookies').origin,
  rateLimit({
    windowMs: 60000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  })
);

router.patch('/users/:id', c.updateUser);

router.post('/subjects', c.createSubject);

router.patch('/subjects/:id', c.updateSubject);

router.delete('/subjects/:id', c.removeSubject);

router.patch('/lessons/:id/status', c.lessonStatus);

module.exports = router;
