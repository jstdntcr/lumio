'use strict';

const { httpError } = require('../services/errors');

const { Op } = require('sequelize');
const { Tutor, Subject, User, Student, Lesson, sequelize } = require('../models');
const { ids } = require('./relations');

const TUTOR_INCLUDE = [
  {
    model: Subject,
    as: 'subjects',
    through: { attributes: [] },
    attributes: ['id', 'name', 'iconName'],
  },
  { model: User, as: 'user', attributes: ['id', 'avatarUrl'] },
];
const PUBLIC_INCLUDE = [
  TUTOR_INCLUDE[0],
  {
    ...TUTOR_INCLUDE[1],
    required: true,
    where: { isActive: true, role: 'tutor' },
  },
];

exports.getAll = async (req, res, next) => {
  try {
    const {
      search,
      subjectId,
      subjectIds,
      city,
      minRating,
      minPrice,
      maxPrice,
      sort = 'rating',
      order = 'DESC',
      limit = 12,
      offset = 0,
    } = req.query;

    const where = { isActive: true };

    if (city) where.city = { [Op.iLike]: `%${city}%` };

    if (minRating) where.rating = { [Op.gte]: parseFloat(minRating) };

    if (minPrice !== undefined || maxPrice !== undefined)
      where.hourlyRate = {
        ...(minPrice !== undefined ? { [Op.gte]: Number(minPrice) } : {}),
        ...(maxPrice !== undefined ? { [Op.lte]: Number(maxPrice) } : {}),
      };

    const selectedSubjects = subjectIds
      ? subjectIds.split(',').map(Number)
      : subjectId
        ? [Number(subjectId)]
        : [];

    if (selectedSubjects.length)
      where.id = {
        [Op.in]: (
          await sequelize.models.TutorSubjects.findAll({
            where: { subjectId: selectedSubjects },
            attributes: ['tutorId'],
          })
        ).map((row) => row.tutorId),
      };

    if (search?.trim()) {
      const pattern = { [Op.iLike]: `%${search.trim()}%` };
      const subjects = await Subject.findAll({
        where: { name: pattern },
        attributes: ['id'],
      });
      const links = subjects.length
        ? await sequelize.models.TutorSubjects.findAll({
            where: { subjectId: subjects.map((subject) => subject.id) },
            attributes: ['tutorId'],
          })
        : [];

      where[Op.or] = [{ name: pattern }, { id: { [Op.in]: links.map((link) => link.tutorId) } }];
    }

    const ALLOWED_SORT = ['rating', 'hourlyRate', 'experienceYears', 'reviewCount'];
    const sortField = ALLOWED_SORT.includes(sort) ? sort : 'rating';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await Tutor.findAndCountAll({
      where,
      include: PUBLIC_INCLUDE,
      limit: Math.min(Number(limit), 50),
      offset: Number(offset),
      order: [
        [sortField, sortOrder],
        ['id', 'ASC'],
      ],
      distinct: true,
    });

    res.json({
      total: count,
      limit: Math.min(Number(limit), 50),
      offset: Number(offset),
      items: rows,
    });
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id, {
      include: PUBLIC_INCLUDE,
    });

    if (!tutor || !tutor.isActive) return res.status(404).json({ error: 'Tutor not found' });

    res.json(tutor);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'subjectIds', 'subjectId', false);
    const { name, bio, hourlyRate, city, experienceYears, photoUrl, phone, userId } = req.body;

    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });

    if (!userId) return res.status(400).json({ error: 'userId is required' });

    const tutor = await sequelize.transaction(async (transaction) => {
      const record = await Tutor.create(
        {
          name: name.trim(),
          bio,
          hourlyRate,
          city,
          experienceYears,
          photoUrl,
          phone,
          userId,
        },
        { transaction }
      );

      if (relationIds !== undefined) await record.setSubjects(relationIds, { transaction });

      return record;
    });
    const result = await Tutor.findByPk(tutor.id, { include: TUTOR_INCLUDE });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'subjectIds', 'subjectId');
    const tutor = await Tutor.findByPk(req.params.id);

    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });

    const allowed = [
      'name',
      'bio',
      'hourlyRate',
      'city',
      'experienceYears',
      'photoUrl',
      'phone',
      'isActive',
    ];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );

    await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(tutor.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      await require('../services/profileIdentity').synchronize(
        user,
        { name: updates.name, avatarUrl: updates.photoUrl },
        transaction
      );
      await tutor.reload({ transaction, lock: transaction.LOCK.UPDATE });

      if (updates.name !== undefined) updates.name = user.name;

      if (updates.photoUrl !== undefined) updates.photoUrl = user.avatarUrl;

      await tutor.update(updates, { transaction });

      if (relationIds !== undefined) await tutor.setSubjects(relationIds, { transaction });

      if (tutor.onboardingRequired) {
        if (tutor.city?.trim() && (await tutor.countSubjects({ transaction })))
          await tutor.update({ onboardingRequired: false, isActive: true }, { transaction });
        else if (tutor.isActive) throw httpError('Choose subjects and enter your city', 400);
      }
    });

    const result = await Tutor.findByPk(tutor.id, { include: TUTOR_INCLUDE });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id);

    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });

    await tutor.destroy();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

// Public choices are derived from active tutors, rather than a fixed city or price list.
exports.options = async (_req, res, next) => {
  try {
    const where = { isActive: true };
    const [cities, maxHourlyRate] = await Promise.all([
      Tutor.findAll({
        where,
        include: [{ ...PUBLIC_INCLUDE[1], attributes: [] }],
        attributes: [[sequelize.fn('DISTINCT', sequelize.col('city')), 'city']],
        order: [['city', 'ASC']],
        raw: true,
      }),
      Tutor.findAll({
        where,
        include: [{ ...PUBLIC_INCLUDE[1], attributes: [] }],
        attributes: [[sequelize.fn('MAX', sequelize.col('hourlyRate')), 'value']],
        raw: true,
      }),
    ]);

    res.json({
      cities: cities
        .map((row) => row.city)
        .filter((city) => typeof city === 'string' && city.trim()),
      maxHourlyRate: maxHourlyRate[0]?.value ?? 0,
    });
  } catch (err) {
    next(err);
  }
};

exports.interaction = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id);

    if (!tutor || !tutor.isActive) return res.status(404).json({ error: 'Tutor not found' });

    const owner = await tutor.getUser();

    if (!owner?.isActive || owner.role !== 'tutor')
      return res.status(404).json({ error: 'Tutor not found' });

    const student =
      req.user.role === 'student'
        ? await Student.findOne({ where: { userId: req.user.id } })
        : null;
    const completed =
      student &&
      (await Lesson.findOne({
        where: { tutorId: tutor.id, status: 'done' },
        include: [
          {
            model: Student,
            as: 'students',
            where: { id: student.id },
            attributes: [],
          },
        ],
        attributes: ['id'],
      }));

    res.json({
      studentId: student?.id ?? null,
      canReview: !!completed,
      isOwnTutor: req.user.role === 'tutor' && tutor.userId === req.user.id,
    });
  } catch (err) {
    next(err);
  }
};
