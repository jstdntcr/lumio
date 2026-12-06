'use strict';

const router = require('express').Router();
const { rateLimit } = require('express-rate-limit');
const { authenticate, roles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const { run } = require('../controllers/documentValidation');

router.post(
  '/upload',
  authenticate,
  roles('tutor', 'admin'),
  rateLimit({
    windowMs: 60000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many uploads' },
  }),
  upload,
  run(async (req, res) => {
    const id = await require('../services/materialFiles').create(req.user, req.file, req.body);
    const { Material, Tutor, Subject, Lesson } = require('../models');
    const result = await Material.findByPk(id, {
      include: [
        { model: Tutor, as: 'tutor', attributes: ['id', 'name'] },
        { model: Subject, as: 'subject', attributes: ['id', 'name'] },
        {
          model: Lesson,
          as: 'lessons',
          attributes: ['id', 'topic'],
          through: { attributes: [] },
        },
      ],
    });

    await Promise.all(
      result.lessons.map((lesson) =>
        require('../realtime/events').publish('lesson:materials-updated', {
          lessonId: lesson.id,
        })
      )
    );
    res.status(201).json(result);
  })
);

module.exports = router;
