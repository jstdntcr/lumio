'use strict';

const { timestamp } = require('../services/input');

const { Op, QueryTypes } = require('sequelize');
const {
  User,
  Tutor,
  Student,
  Subject,
  Lesson,
  Material,
  Booking,
  sequelize,
} = require('../models');
const admin = require('../services/admin');
const run = require('../middleware/asyncHandler');

exports.users = run(async (req, res) => {
  const { search, limit, offset } = admin.query(req.query, ['role', 'active']);
  const where = {};

  if (req.query.role) {
    if (!admin.roles.includes(req.query.role)) throw admin.problem('ADMIN_INVALID_INPUT');

    where.role = req.query.role;
  }

  if (req.query.active !== undefined) {
    if (!['true', 'false'].includes(req.query.active)) throw admin.problem('ADMIN_INVALID_INPUT');

    where.isActive = req.query.active === 'true';
  }

  if (search)
    where[Op.or] = [
      { name: { [Op.iLike]: admin.pattern(search) } },
      { email: { [Op.iLike]: admin.pattern(search) } },
      ...(/^#?[1-9]\d*$/.test(search) ? [{ id: admin.id(search.replace('#', '')) }] : []),
    ];

  const { count, rows } = await User.findAndCountAll({
    where,
    attributes: admin.userFields,
    order: [
      ['createdAt', 'DESC'],
      ['id', 'DESC'],
    ],
    limit,
    offset,
  });

  res.json({ items: rows, total: count, limit, offset });
});

exports.updateUser = run(async (req, res) =>
  res.json(await admin.updateUser(req.user.id, admin.id(req.params.id), req.body))
);

exports.subjects = run(async (req, res) => {
  const { search, limit, offset } = admin.query(req.query);
  const where = search
    ? {
        [Op.or]: [
          { name: { [Op.iLike]: admin.pattern(search) } },
          ...(/^#?[1-9]\d*$/.test(search) ? [{ id: admin.id(search.replace('#', '')) }] : []),
        ],
      }
    : {};
  const { count, rows } = await Subject.findAndCountAll({
    where,
    order: [
      ['name', 'ASC'],
      ['id', 'ASC'],
    ],
    limit,
    offset,
  });
  const ids = rows.map((row) => row.id);
  const names = ['lessons', 'materials', 'bookings', 'tutors'];
  const groups = await Promise.all(
    [Lesson, Material, Booking, sequelize.models.TutorSubjects].map((Model) =>
      Model.count({ where: { subjectId: ids }, group: ['subjectId'] })
    )
  );
  const maps = groups.map(
    (group) => new Map(group.map((row) => [row.subjectId, Number(row.count)]))
  );

  res.json({
    total: count,
    limit,
    offset,
    items: rows.map((row) => ({
      ...row.toJSON(),
      usage: Object.fromEntries(names.map((name, index) => [name, maps[index].get(row.id) || 0])),
    })),
  });
});

exports.createSubject = run(async (req, res) =>
  res.status(201).json(await admin.saveSubject(null, req.body))
);

exports.updateSubject = run(async (req, res) =>
  res.json(await admin.saveSubject(admin.id(req.params.id), req.body))
);

exports.removeSubject = run(async (req, res) => {
  await admin.removeSubject(admin.id(req.params.id));
  res.status(204).end();
});

exports.lessons = run(async (req, res) => {
  const { search, limit, offset } = admin.query(req.query, [
    'status',
    'subjectId',
    'tutorId',
    'from',
    'to',
  ]);
  const where = {};

  if (req.query.status) {
    if (!['planned', 'done', 'cancelled'].includes(req.query.status))
      throw admin.problem('ADMIN_INVALID_INPUT');

    where.status = req.query.status;
  }

  for (const key of ['subjectId', 'tutorId'])
    if (req.query[key]) where[key] = admin.id(req.query[key]);

  for (const key of ['from', 'to'])
    if (req.query[key]) {
      if (!timestamp(req.query[key])) throw admin.problem('ADMIN_INVALID_INPUT');

      where.scheduledAt = {
        ...where.scheduledAt,
        [key === 'from' ? Op.gte : Op.lt]: new Date(req.query[key]),
      };
    }

  if (req.query.from && req.query.to && Date.parse(req.query.from) >= Date.parse(req.query.to))
    throw admin.problem('ADMIN_INVALID_INPUT');

  if (search) {
    const match = { name: { [Op.iLike]: admin.pattern(search) } };
    const [teachers, students] = await Promise.all([
      Tutor.findAll({ where: match, attributes: ['id'] }),
      Student.findAll({ where: match, attributes: ['id'] }),
    ]);
    const links = await sequelize.models.LessonStudents.findAll({
      where: { studentId: students.map((row) => row.id) },
      attributes: ['lessonId'],
    });

    where[Op.or] = [
      { topic: { [Op.iLike]: admin.pattern(search) } },
      ...(/^#?[1-9]\d*$/.test(search) ? [{ id: admin.id(search.replace('#', '')) }] : []),
      { tutorId: teachers.map((row) => row.id) },
      { id: links.map((row) => row.lessonId) },
    ];
  }

  const { count, rows } = await Lesson.findAndCountAll({
    where,
    attributes: ['id', 'topic', 'scheduledAt', 'durationMinutes', 'status'],
    include: [
      { model: Tutor, as: 'tutor', attributes: ['id', 'name'] },
      {
        model: Student,
        as: 'students',
        attributes: ['id', 'name'],
        through: { attributes: [] },
      },
      { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
    ],
    order: [
      ['scheduledAt', 'DESC'],
      ['id', 'DESC'],
    ],
    distinct: true,
    limit,
    offset,
  });

  res.json({ total: count, limit, offset, items: rows });
});

exports.lessonStatus = run(async (req, res) => {
  const id = admin.id(req.params.id);

  admin.object(req.body, ['status', 'expectedStatus']);

  if (
    !['planned', 'done', 'cancelled'].includes(req.body.status) ||
    (req.body.expectedStatus !== undefined &&
      !['planned', 'done', 'cancelled'].includes(req.body.expectedStatus))
  )
    throw admin.problem('ADMIN_INVALID_INPUT');

  const lesson = await sequelize.transaction(async (transaction) => {
    const lesson = await Lesson.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!lesson) throw admin.problem('ADMIN_NOT_FOUND', 404);

    if (req.body.expectedStatus !== undefined && lesson.status !== req.body.expectedStatus)
      throw admin.problem('ADMIN_STALE_RECORD', 409);

    const changed = lesson.status !== req.body.status;
    await lesson.update({ status: req.body.status }, { transaction });
    if (changed)
      await require('../services/notifications').lessonChanged(
        lesson.id,
        req.body.status,
        +lesson.updatedAt,
        transaction
      );
    return lesson;
  });

  await require('../realtime/events').publish('lesson:updated', {
    lessonId: id,
    status: lesson.status,
  });
  res.json({ id, status: lesson.status });
});

async function statistics(parameters) {
  if (
    Object.keys(parameters).some((key) => key !== 'days') ||
    (parameters.days !== undefined && !['7', '30', '90'].includes(parameters.days))
  )
    throw admin.problem('ADMIN_INVALID_INPUT');

  const days = Number(parameters.days || 30);
  const to = new Date();

  to.setUTCHours(24, 0, 0, 0);

  const from = new Date(+to - days * 86400000);
  const replacements = { from: from.toISOString(), to: to.toISOString() };
  const range = { [Op.gte]: from, [Op.lt]: to };
  const activity = `
    SELECT
      to_char(l."scheduledAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
      s."userId"
    FROM "Lessons" l
    JOIN "LessonStudents" ls ON ls."lessonId" = l.id
    JOIN "Students" s ON s.id = ls."studentId"
    WHERE l.status = 'done'
      AND l."scheduledAt" >= :from
      AND l."scheduledAt" < :to
    UNION
    SELECT
      to_char(l."scheduledAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
      t."userId"
    FROM "Lessons" l
    JOIN "Tutors" t ON t.id = l."tutorId"
    WHERE l.status = 'done'
      AND l."scheduledAt" >= :from
      AND l."scheduledAt" < :to
  `;
  const query = (sql) => sequelize.query(sql, { replacements, type: QueryTypes.SELECT });
  const [
    users,
    activeUsers,
    subjects,
    lessons,
    pendingBookings,
    roleRows,
    statusRows,
    registrations,
    lessonDays,
    activityDays,
    participantRows,
  ] = await Promise.all([
    User.count(),
    User.count({ where: { isActive: true } }),
    Subject.count(),
    Lesson.count(),
    Booking.count({ where: { status: 'pending' } }),
    User.count({ group: ['role'] }),
    Lesson.count({ where: { scheduledAt: range }, group: ['status'] }),
    query(
      `SELECT
         to_char("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
         count(*)::int AS value
       FROM "Users"
       WHERE "createdAt" >= :from AND "createdAt" < :to
       GROUP BY 1`
    ),
    query(
      `SELECT
         to_char("scheduledAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
         count(*)::int AS lessons,
         count(*) FILTER (WHERE status = 'done')::int AS done,
         count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
       FROM "Lessons"
       WHERE "scheduledAt" >= :from AND "scheduledAt" < :to
       GROUP BY 1`
    ),
    query(
      `SELECT day,count(DISTINCT "userId")::int AS participants FROM (${activity}) a GROUP BY day`
    ),
    query(`SELECT count(DISTINCT "userId")::int AS value FROM (${activity}) a`),
  ]);
  const registrationMap = new Map(registrations.map((row) => [row.day, row.value]));
  const lessonMap = new Map(lessonDays.map((row) => [row.day, row]));
  const activityMap = new Map(activityDays.map((row) => [row.day, row.participants]));
  const series = Array.from({ length: days }, (_, index) => {
    const date = new Date(+from + index * 86400000).toISOString().slice(0, 10);
    const row = lessonMap.get(date);

    return {
      date,
      registrations: registrationMap.get(date) || 0,
      lessons: row?.lessons || 0,
      done: row?.done || 0,
      cancelled: row?.cancelled || 0,
      participants: activityMap.get(date) || 0,
    };
  });

  return {
    range: {
      from: from.toISOString(),
      to: to.toISOString(),
      days,
      timeZone: 'UTC',
    },
    totals: {
      users,
      activeUsers,
      blockedUsers: users - activeUsers,
      subjects,
      lessons,
      pendingBookings,
      registrations: series.reduce((sum, row) => sum + row.registrations, 0),
      completed: series.reduce((sum, row) => sum + row.done, 0),
      activeParticipants: participantRows[0].value,
    },
    roles: Object.fromEntries(
      admin.roles.map((role) => [
        role,
        Number(roleRows.find((row) => row.role === role)?.count || 0),
      ])
    ),
    lessonStatuses: Object.fromEntries(
      ['planned', 'done', 'cancelled'].map((status) => [
        status,
        Number(statusRows.find((row) => row.status === status)?.count || 0),
      ])
    ),
    series,
  };
}

exports.stats = run(async (req, res) => res.json(await statistics(req.query)));

exports.exportStats = run(async (req, res) => {
  const { format = 'csv', ...query } = req.query;
  if (!['csv', 'json'].includes(format)) throw admin.problem('ADMIN_INVALID_INPUT');
  const data = await statistics(query);
  const name = `lumio-statistics-${data.range.to.slice(0, 10)}.${format}`;
  res.attachment(name);
  if (format === 'json') return res.type('application/json').send(JSON.stringify(data, null, 2));
  const rows = [
    [
      'section',
      'key',
      'date',
      'value',
      'registrations',
      'lessons',
      'done',
      'cancelled',
      'participants',
    ],
  ];
  for (const section of ['totals', 'roles', 'lessonStatuses'])
    for (const [key, value] of Object.entries(data[section]))
      rows.push([section, key, '', value, '', '', '', '', '']);
  for (const row of data.series)
    rows.push([
      'daily',
      '',
      row.date,
      '',
      row.registrations,
      row.lessons,
      row.done,
      row.cancelled,
      row.participants,
    ]);
  const quote = (value) => '"' + String(value).replaceAll('"', '""') + '"';
  res
    .type('text/csv; charset=utf-8')
    .send('\ufeff' + rows.map((row) => row.map(quote).join(',')).join('\r\n'));
});
