'use strict';

const { timestamp } = require('../services/input');

const { Op } = require('sequelize');
const { Tutor, Student, Subject, Lesson, Booking, sequelize } = require('../models');
const { fail } = require('../services/auth');
const lessonInclude = [
  { model: Tutor, as: 'tutor', attributes: ['id', 'name', 'photoUrl'] },
  {
    model: Student,
    as: 'students',
    attributes: ['id', 'name'],
    through: { attributes: [] },
  },
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
];

function range(query, name, days) {
  if (!timestamp(query[`${name}From`]) || !timestamp(query[`${name}To`]))
    throw fail(`Invalid ${name} range`, 400);

  const from = new Date(query[`${name}From`]);
  const to = new Date(query[`${name}To`]);

  if (
    !Number.isFinite(+from) ||
    !Number.isFinite(+to) ||
    +to <= +from ||
    +to - +from > days * 86400000
  )
    throw fail(`Invalid ${name} range`, 400);

  return { [Op.gte]: from, [Op.lt]: to };
}

exports.get = async (req, res, next) => {
  try {
    const week = range(req.query, 'week', 8);
    const month = range(req.query, 'month', 32);
    const user = req.user;

    if (!['student', 'parent', 'tutor'].includes(user.role))
      throw fail('Dashboard is available to students, parents and tutors', 403);

    const tutor =
      user.role === 'tutor'
        ? await Tutor.findOne({
            where: { userId: user.id },
            include: [{ model: Subject, as: 'subjects', through: { attributes: [] } }],
          })
        : null;
    const children =
      user.role === 'parent'
        ? await user.getChildren({
            attributes: ['id', 'name', 'grade'],
            order: [['name', 'ASC']],
          })
        : [];
    let studentIds =
      user.role === 'student'
        ? (
            await Student.findAll({
              where: { userId: user.id },
              attributes: ['id'],
            })
          ).map((s) => s.id)
        : children.map((s) => s.id);

    if (req.query.studentId !== undefined) {
      if (
        user.role !== 'parent' ||
        !/^\d+$/.test(req.query.studentId) ||
        !studentIds.includes(Number(req.query.studentId))
      )
        throw fail('Forbidden child', 403);

      studentIds = [Number(req.query.studentId)];
    }

    if (user.role === 'tutor' && !tutor) throw fail('Tutor profile not found', 404);

    const links = tutor
      ? []
      : await sequelize.models.LessonStudents.findAll({
          where: { studentId: studentIds },
          attributes: ['lessonId'],
        });
    const lessonScope = tutor ? { tutorId: tutor.id } : { id: links.map((l) => l.lessonId) };
    const bookingScope = tutor ? { tutorId: tutor.id } : { studentId: studentIds };
    const scoped = (extra) => ({ [Op.and]: [lessonScope, extra] });
    const [
      upcoming,
      weekly,
      completedMonth,
      lessonsMonth,
      pendingBookings,
      bookingTotal,
      bookings,
      ownLessons,
    ] = await Promise.all([
      Lesson.findAll({
        where: scoped({
          status: 'planned',
          [Op.and]: [
            sequelize.literal(
              '"Lesson"."scheduledAt" + "Lesson"."durationMinutes" * INTERVAL \'1 minute\' > CURRENT_TIMESTAMP'
            ),
          ],
        }),
        include: lessonInclude,
        order: [
          ['scheduledAt', 'ASC'],
          ['id', 'ASC'],
        ],
        limit: 3,
      }),
      Lesson.findAndCountAll({
        where: scoped({ scheduledAt: week }),
        include: lessonInclude,
        order: [
          ['scheduledAt', 'ASC'],
          ['id', 'ASC'],
        ],
        limit: 100,
        distinct: true,
      }),
      Lesson.count({ where: scoped({ scheduledAt: month, status: 'done' }) }),
      Lesson.count({
        where: scoped({ scheduledAt: month, status: { [Op.ne]: 'cancelled' } }),
      }),
      Booking.count({ where: { ...bookingScope, status: 'pending' } }),
      Booking.count({ where: bookingScope }),
      Booking.findAll({
        where: bookingScope,
        include: [
          { model: Tutor, as: 'tutor', attributes: ['id', 'name'] },
          { model: Student, as: 'student', attributes: ['id', 'name'] },
          { model: Subject, as: 'subject', attributes: ['id', 'name'] },
        ],
        order: tutor
          ? [
              [sequelize.literal("CASE WHEN status = 'pending' THEN 0 ELSE 1 END"), 'ASC'],
              ['createdAt', 'ASC'],
              ['id', 'ASC'],
            ]
          : [
              ['updatedAt', 'DESC'],
              ['id', 'DESC'],
            ],
        limit: 50,
      }),
      Lesson.findAll({ where: lessonScope, attributes: ['id', 'tutorId'] }),
    ]);
    const relatedBookings = await Booking.findAll({
      where: { ...bookingScope, status: { [Op.ne]: 'rejected' } },
      attributes: ['studentId', 'tutorId'],
    });
    const pupils = tutor
      ? await sequelize.models.LessonStudents.findAll({
          where: { lessonId: ownLessons.map((l) => l.id) },
          attributes: ['studentId'],
        })
      : [];
    const students = tutor
      ? await Student.findAll({
          where: {
            id: [
              ...new Set([
                ...pupils.map((p) => p.studentId),
                ...relatedBookings.map((b) => b.studentId),
              ]),
            ],
          },
          attributes: ['id', 'name', 'grade'],
          order: [['name', 'ASC']],
        })
      : [];
    const tutors = tutor
      ? []
      : await Tutor.findAll({
          where: {
            id: [
              ...new Set([
                ...ownLessons.map((l) => l.tutorId),
                ...relatedBookings.map((b) => b.tutorId),
              ]),
            ],
          },
          attributes: ['id', 'name', 'photoUrl'],
          order: [['name', 'ASC']],
        });
    const childStats = await Promise.all(
      children.map(async (child) => ({
        ...child.toJSON(),
        completedMonth: await Lesson.count({
          where: { scheduledAt: month, status: 'done' },
          include: [
            {
              model: Student,
              as: 'students',
              where: { id: child.id },
              attributes: [],
              through: { attributes: [] },
            },
          ],
          distinct: true,
        }),
      }))
    );

    res.set('Cache-Control', 'private, no-store').json({
      tutor,
      children: childStats,
      students,
      tutors,
      upcoming,
      week: { items: weekly.rows, total: weekly.count },
      bookings,
      bookingTotal,
      stats: {
        completedMonth,
        lessonsMonth,
        pendingBookings,
        students: new Set(pupils.map((p) => p.studentId)).size,
        rating: tutor?.reviewCount ? tutor.rating : null,
      },
    });
  } catch (error) {
    next(error);
  }
};
