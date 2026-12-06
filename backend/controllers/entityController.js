'use strict';

const { Op } = require('sequelize');
const db = require('../models');
const admin = require('../services/admin');
const run = require('../middleware/asyncHandler');
const registry = {
  users: [db.User, admin.userFields, ['name', 'email'], ['role', 'isActive']],
  tutors: [
    db.Tutor,
    [
      'id',
      'userId',
      'name',
      'city',
      'hourlyRate',
      'experienceYears',
      'rating',
      'reviewCount',
      'isActive',
      'onboardingRequired',
      'createdAt',
      'updatedAt',
    ],
    ['name', 'city'],
    ['userId', 'isActive'],
  ],
  students: [
    db.Student,
    ['id', 'userId', 'name', 'grade', 'createdAt', 'updatedAt'],
    ['name'],
    ['userId', 'grade'],
  ],
  subjects: [
    db.Subject,
    ['id', 'name', 'description', 'iconName', 'createdAt', 'updatedAt'],
    ['name'],
    [],
  ],
  lessons: [
    db.Lesson,
    [
      'id',
      'tutorId',
      'subjectId',
      'topic',
      'scheduledAt',
      'durationMinutes',
      'status',
      'createdAt',
      'updatedAt',
    ],
    ['topic'],
    ['tutorId', 'subjectId', 'status'],
  ],
  bookings: [
    db.Booking,
    [
      'id',
      'tutorId',
      'studentId',
      'subjectId',
      'lessonId',
      'status',
      'requestedAt',
      'createdAt',
      'updatedAt',
    ],
    [],
    ['tutorId', 'studentId', 'subjectId', 'lessonId', 'status'],
  ],
  materials: [
    db.Material,
    [
      'id',
      'tutorId',
      'subjectId',
      'uploadedBy',
      'title',
      'type',
      'fileName',
      'fileSize',
      'createdAt',
      'updatedAt',
    ],
    ['title', 'fileName'],
    ['tutorId', 'subjectId', 'uploadedBy', 'type'],
  ],
  notifications: [
    db.EmailOutbox,
    [
      'id',
      'recipientId',
      'kind',
      'status',
      'attempts',
      'nextAttemptAt',
      'sentAt',
      'lastError',
      'createdAt',
      'updatedAt',
    ],
    ['kind'],
    ['recipientId', 'status'],
  ],
};
const mongo = {
  reviews: [
    () => require('../mongo').Review,
    [
      '_id',
      'tutorId',
      'studentId',
      'authorId',
      'authorName',
      'rating',
      'comment',
      'createdAt',
      'updatedAt',
    ],
    ['authorName', 'comment'],
    ['tutorId', 'studentId', 'authorId'],
  ],
  messages: [
    () => require('../mongo').ChatMessage,
    ['_id', 'lessonId', 'senderId', 'senderName', 'text', 'editedAt', 'createdAt', 'updatedAt'],
    ['senderName', 'text'],
    ['lessonId', 'senderId'],
  ],
  recordings: [
    () => require('../mongo/LessonRecording'),
    [
      '_id',
      'lessonId',
      'ownerId',
      'status',
      'locale',
      'speechLanguage',
      'audioExpired',
      'incomplete',
      'expiresAt',
      'createdAt',
      'updatedAt',
    ],
    [],
    ['lessonId', 'ownerId', 'status'],
  ],
};

exports.list = run(async (req, res) => {
  const entity = req.query.entity || 'users';
  const entry = registry[entity] || mongo[entity];
  if (!entry || !Object.hasOwn({ ...registry, ...mongo }, entity))
    throw admin.problem('ADMIN_INVALID_INPUT');
  const [source, columns, searchFields, filters] = entry;
  const { limit, offset, search } = admin.query(req.query, [
    'entity',
    'id',
    ...filters,
    ...(entity === 'materials' || entity === 'lessons' ? ['studentId', 'lessonId'] : []),
  ]);
  const where = {};
  const mongoEntity = !!mongo[entity];
  if (req.query.id) {
    if (mongoEntity) {
      if (!/^[a-f\d]{24}$/i.test(req.query.id)) throw admin.problem('ADMIN_INVALID_INPUT');
      where._id = req.query.id;
    } else where.id = admin.id(req.query.id);
  }
  for (const field of filters)
    if (req.query[field] !== undefined && req.query[field] !== '') {
      const value = req.query[field];
      if (field === 'isActive') {
        if (!['true', 'false'].includes(value)) throw admin.problem('ADMIN_INVALID_INPUT');
        where[field] = value === 'true';
      } else if (field === 'role') {
        if (!admin.roles.includes(value)) throw admin.problem('ADMIN_INVALID_INPUT');
        where[field] = value;
      } else if (['type', 'status'].includes(field)) {
        if (!/^[a-z_]{1,30}$/.test(value)) throw admin.problem('ADMIN_INVALID_INPUT');
        where[field] = value;
      } else where[field] = admin.id(value);
    }
  if (entity === 'materials' && req.query.lessonId) {
    const links = await db.sequelize.models.LessonMaterials.findAll({
      where: { lessonId: admin.id(req.query.lessonId) },
      attributes: ['materialId'],
    });
    where[Op.and] = [{ id: links.map((row) => row.materialId) }];
  }
  if (entity === 'lessons' && req.query.studentId) {
    const links = await db.sequelize.models.LessonStudents.findAll({
      where: { studentId: admin.id(req.query.studentId) },
      attributes: ['lessonId'],
    });
    where[Op.and] = [{ id: links.map((row) => row.lessonId) }];
  }
  if (search && searchFields.length) {
    if (mongoEntity)
      where.$or = searchFields.map((field) => ({
        [field]: { $regex: search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' },
      }));
    else
      where[Op.or] = searchFields.map((field) => ({
        [field]: { [Op.iLike]: admin.pattern(search) },
      }));
  }
  let items, total;
  if (mongoEntity) {
    if (require('../config/mongo').connection.readyState !== 1)
      throw admin.problem('Document storage unavailable', 503);
    const Model = source();
    [items, total] = await Promise.all([
      Model.find(where)
        .select(columns.join(' '))
        .sort({ _id: -1 })
        .skip(offset)
        .limit(limit)
        .lean(),
      Model.countDocuments(where),
    ]);
  } else {
    const result = await source.findAndCountAll({
      where,
      attributes: columns,
      order: [['id', 'DESC']],
      limit,
      offset,
    });
    items = result.rows;
    total = result.count;
  }
  res.json({
    items,
    total,
    limit,
    offset,
    columns,
    options: {
      ...(filters.includes('role') ? { role: admin.roles } : {}),
      ...(filters.includes('isActive') ? { isActive: ['true', 'false'] } : {}),
      ...(filters.includes('type') ? { type: ['file', 'link', 'video'] } : {}),
      ...(filters.includes('status')
        ? {
            status:
              entity === 'lessons'
                ? ['planned', 'done', 'cancelled']
                : entity === 'bookings'
                  ? ['pending', 'accepted', 'rejected']
                  : entity === 'notifications'
                    ? ['pending', 'sending', 'sent', 'failed', 'skipped']
                    : [
                        'recording',
                        'interrupted',
                        'queued',
                        'processing',
                        'failed',
                        'ready',
                        'empty',
                        'needs_review',
                      ],
          }
        : {}),
    },
    filters: [
      'id',
      ...filters,
      ...(entity === 'materials' ? ['lessonId'] : entity === 'lessons' ? ['studentId'] : []),
    ],
  });
});
