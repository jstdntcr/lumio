'use strict';

const router = require('express').Router();
const multer = require('multer');
const { rateLimit } = require('express-rate-limit');
const { authenticate, roles } = require('../middleware/auth');
const { origin, originOnly } = require('../services/cookies');
const { upload } = require('../middleware/upload');
const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const { sqlId } = require('../controllers/documentValidation');
const homework = require('../controllers/homeworkController');
const board = require('../controllers/lessonBoardController');
const quizzes = require('../controllers/lessonQuizController');

const access = async (req, res, next) => {
  try {
    req.lessonId = sqlId(req.params.lessonId);
    req.lesson = await lessonAccess(req.user, req.lessonId, true);
    res.set('Cache-Control', 'private, no-store');
    next();
  } catch (error) {
    next(error);
  }
};
const planned = (req, _res, next) =>
  next(req.lesson.status === 'planned' ? undefined : fail('Lesson is not planned', 409));
const openSubmissions = (req, _res, next) =>
  next(req.lesson.status === 'cancelled' ? fail('Lesson cancelled', 409) : undefined);
const writeLimit = rateLimit({
  windowMs: 60000,
  limit: 180,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
});
const uploadLimit = rateLimit({
  windowMs: 60000,
  limit: 15,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user.id),
});
const parsePhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2, fieldSize: 32, parts: 4 },
}).single('file');
const uploadPhoto = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next(fail('multipart/form-data required', 415));

  parsePhoto(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(fail('Use a photo up to 5 MiB', 413));

    next(error);
  });
};
const participant = [authenticate, roles('student', 'tutor'), access];
const student = [authenticate, roles('student'), access];
const tutor = [authenticate, roles('tutor'), access];

router.get('/lessons/:lessonId/homework', participant, homework.list);
router.post(
  '/lessons/:lessonId/homework',
  student,
  originOnly,
  openSubmissions,
  uploadLimit,
  upload,
  homework.submit
);
router.get('/lessons/:lessonId/homework/:submissionId/download', participant, homework.download);
router.patch(
  '/lessons/:lessonId/homework/:submissionId',
  tutor,
  origin,
  writeLimit,
  homework.review
);

router.get('/lessons/:lessonId/board', participant, board.list);
router.post(
  '/lessons/:lessonId/board/strokes',
  participant,
  origin,
  planned,
  writeLimit,
  board.stroke
);
router.post(
  '/lessons/:lessonId/board/photos',
  participant,
  originOnly,
  planned,
  uploadLimit,
  uploadPhoto,
  board.image
);
router.get('/lessons/:lessonId/board/photos/:itemId', participant, board.photo);
router.delete(
  '/lessons/:lessonId/board/:itemId',
  participant,
  originOnly,
  planned,
  writeLimit,
  board.remove
);

router.get('/lessons/:lessonId/quizzes', participant, quizzes.list);
router.post(
  '/lessons/:lessonId/quizzes',
  tutor,
  origin,
  openSubmissions,
  writeLimit,
  quizzes.create
);
router.get('/lessons/:lessonId/quizzes/:quizId', participant, quizzes.get);
router.post(
  '/lessons/:lessonId/quizzes/:quizId/attempts',
  student,
  origin,
  openSubmissions,
  writeLimit,
  quizzes.attempt
);
router.patch(
  '/lessons/:lessonId/quizzes/:quizId/attempts/:attemptId',
  tutor,
  origin,
  writeLimit,
  quizzes.review
);

module.exports = router;
