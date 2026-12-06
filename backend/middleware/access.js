'use strict';

const { Op } = require('sequelize');
const db = require('../models');
const { authenticate } = require('./auth');
const resources = {
  subjects: db.Subject,
  tutors: db.Tutor,
  students: db.Student,
  lessons: db.Lesson,
  bookings: db.Booking,
  materials: db.Material,
};
const forbidden = (res) => res.status(403).json({ error: 'Forbidden' });

exports.scope = (req, where = {}) => (req.dataScope ? { [Op.and]: [where, req.dataScope] } : where);

exports.authorize = (req, res, next) => {
  const [resource, id] = req.path.split('/').filter(Boolean);
  const Model = resources[resource];

  if (!Model) return next();

  const read = ['GET', 'HEAD'].includes(req.method);

  if (read && ['subjects', 'tutors'].includes(resource)) return next();

  authenticate(req, res, async (err) => {
    if (err) return next(err);

    try {
      const user = req.user;

      if (user.role === 'admin') return next();

      const tutor =
        user.role === 'tutor' ? await db.Tutor.findOne({ where: { userId: user.id } }) : null;
      let studentIds = [];

      if (user.role === 'student')
        studentIds = (
          await db.Student.findAll({
            where: { userId: user.id },
            attributes: ['id'],
          })
        ).map((s) => s.id);

      if (user.role === 'parent')
        studentIds = (await user.getChildren({ attributes: ['id'] })).map((s) => s.id);

      const lessons = tutor
        ? await db.Lesson.findAll({
            where: { tutorId: tutor.id },
            attributes: ['id'],
          })
        : await db.sequelize.models.LessonStudents.findAll({
            where: { studentId: studentIds },
            attributes: ['lessonId'],
          });
      const lessonIds = lessons.map((l) => (tutor ? l.id : l.lessonId));

      req.accessibleLessonIds = lessonIds;

      if (resource === 'subjects') return forbidden(res);

      if (resource === 'tutors') {
        if (!tutor || req.method !== 'PUT' || Number(id) !== tutor.id) return forbidden(res);
      } else if (resource === 'students') {
        const visible = tutor
          ? (
              await db.sequelize.models.LessonStudents.findAll({
                where: { lessonId: lessonIds },
                attributes: ['studentId'],
              })
            ).map((s) => s.studentId)
          : studentIds;

        req.dataScope = { id: visible };

        if (
          !read &&
          (user.role !== 'student' || req.method !== 'PUT' || !studentIds.includes(Number(id)))
        )
          return forbidden(res);

        if (!read && (req.body.parentIds !== undefined || req.body.parentId !== undefined))
          return forbidden(res);
      } else if (resource === 'lessons') {
        req.dataScope = { id: lessonIds };

        if (!read) {
          if (!tutor) return forbidden(res);

          if (req.method === 'POST' && Number(req.body.tutorId) !== tutor.id) return forbidden(res);
        }
      } else if (resource === 'bookings') {
        req.dataScope = tutor ? { tutorId: tutor.id } : { studentId: studentIds };

        if (!read) {
          if (req.method === 'POST') {
            if (user.role !== 'student' || !studentIds.includes(Number(req.body.studentId)))
              return forbidden(res);
          } else if (!tutor || req.method !== 'PATCH') return forbidden(res);
        }
      } else if (resource === 'materials') {
        if (req.query.lessonId && !lessonIds.includes(Number(req.query.lessonId)))
          return forbidden(res);

        const links = await db.sequelize.models.LessonMaterials.findAll({
          where: { lessonId: lessonIds },
          attributes: ['materialId'],
        });

        req.dataScope = tutor ? { tutorId: tutor.id } : { id: links.map((l) => l.materialId) };

        if (!read) {
          if (!tutor) return forbidden(res);

          if (req.method === 'POST' && Number(req.body.tutorId) !== tutor.id) return forbidden(res);

          const ids = require('../controllers/relations').ids(req.body, 'lessonIds', 'lessonId');

          if (ids && ids.some((id) => !lessonIds.includes(id))) return forbidden(res);
        }
      }

      if (id) {
        const record = await Model.findByPk(id);

        if (!record) return res.status(404).json({ error: 'Record not found' });

        if (
          req.dataScope &&
          !(await Model.findOne({
            where: { [Op.and]: [{ id }, req.dataScope] },
          }))
        )
          return forbidden(res);
      }

      next();
    } catch (e) {
      next(e);
    }
  });
};
