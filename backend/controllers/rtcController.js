'use strict';

const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const v = require('./documentValidation');

exports.config = v.run(async (req, res) => {
  const lesson = await lessonAccess(req.user, v.sqlId(req.params.lessonId), true);

  if (lesson.status !== 'planned') throw fail('Lesson is not planned', 409);

  res
    .set('Cache-Control', 'private, no-store')
    .json(require('../config/rtc').configuration(req.user.id));
});
