'use strict';

const express = require('express');
const router = express.Router();
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/recordingController');

router.use(
  '/lessons/:lessonId/assistant',
  require('../middleware/auth').authenticate,
  require('../config/mongo').ready
);

const base = '/lessons/:lessonId/assistant';

router.get(base, c.get);

router.get(base + '/audio/:index', c.audio);

router.use(
  base,
  (req, res, next) => {
    if (
      (req.headers.origin && !require('../config/origins').isAllowedOrigin(req.headers.origin)) ||
      req.headers['sec-fetch-site'] === 'cross-site'
    )
      return res.status(403).json({ error: 'Origin not allowed' });

    next();
  },
  rateLimit({
    windowMs: 60000,
    limit: 40,
    legacyHeaders: false,
    standardHeaders: 'draft-8',
  })
);

router.post(base, c.start);

router.post(base + '/heartbeat', c.heartbeat);

router.post(base + '/finish', c.finish);

router.post(base + '/retry', c.retry);

router.delete(base, c.remove);

router.put(
  base + '/chunks/:index',
  express.raw({
    type: ['audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'],
    limit: '2mb',
  }),
  c.chunk
);

module.exports = router;
