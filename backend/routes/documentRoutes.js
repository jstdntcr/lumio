'use strict';

const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { ready } = require('../config/mongo');
const { rateLimit } = require('express-rate-limit');
const r = require('../controllers/reviewController');
const m = require('../controllers/messageController');
const limit = rateLimit({
  windowMs: 60000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many document writes' },
});

router.get('/tutors/:tutorId/reviews', ready, r.list);

router.get('/tutors/:tutorId/reviews/mine', authenticate, ready, r.mine);

router.post('/tutors/:tutorId/reviews', authenticate, ready, limit, r.create);

router.patch('/reviews/:reviewId', authenticate, ready, limit, r.update);

router.delete('/reviews/:reviewId', authenticate, ready, limit, r.remove);

router.put('/reviews/:reviewId/like', authenticate, ready, limit, r.like);

router.delete('/reviews/:reviewId/like', authenticate, ready, limit, r.like);

router.post('/reviews/:reviewId/replies', authenticate, ready, limit, r.reply);

router.delete('/reviews/:reviewId/replies/:replyId', authenticate, ready, limit, r.removeReply);

router.get('/lessons/:lessonId/messages', authenticate, ready, m.list);

router.get(
  '/lessons/:lessonId/rtc-config',
  authenticate,
  require('../controllers/rtcController').config
);

router.post('/lessons/:lessonId/messages', authenticate, ready, limit, m.create);
router.patch('/lessons/:lessonId/messages/:messageId', authenticate, ready, limit, m.edit);

router.put('/lessons/:lessonId/messages/:messageId/read', authenticate, ready, limit, m.read);

router.delete('/lessons/:lessonId/messages/:messageId', authenticate, ready, limit, m.remove);

module.exports = router;
