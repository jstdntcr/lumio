'use strict';
const { Op } = require('sequelize');
const { Tutor, Subject, User, sequelize } = require('../models');
const { ids } = require('./relations');

const TUTOR_INCLUDE = [
  { model: Subject, as: 'subjects', through: { attributes: [] }, attributes: ['id', 'name', 'iconName'] },
  { model: User,    as: 'user',    attributes: ['id', 'avatarUrl'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const {
      search, subjectId, city, minRating,
      sort = 'rating', order = 'DESC',
      limit = 12, offset = 0,
    } = req.query;

    const where = { isActive: true };
    if (city)      where.city   = { [Op.iLike]: `%${city}%` };
    if (minRating) where.rating = { [Op.gte]: parseFloat(minRating) };
    if (subjectId) where.id = { [require('sequelize').Op.in]: (await sequelize.models.TutorSubjects.findAll({ where: { subjectId: Number(subjectId) }, attributes: ['tutorId'] })).map(row => row.tutorId) };
    if (search?.trim()) {
      const pattern = { [Op.iLike]: `%${search.trim()}%` };
      const subjects = await Subject.findAll({ where: { name: pattern }, attributes: ['id'] });
      const links = subjects.length ? await sequelize.models.TutorSubjects.findAll({ where: { subjectId: subjects.map(subject => subject.id) }, attributes: ['tutorId'] }) : [];
      where[Op.or] = [{ name: pattern }, { id: { [Op.in]: links.map(link => link.tutorId) } }];
    }

    const ALLOWED_SORT = ['rating', 'hourlyRate', 'experienceYears', 'reviewCount'];
    const sortField = ALLOWED_SORT.includes(sort) ? sort : 'rating';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await Tutor.findAndCountAll({
      where,
      include: TUTOR_INCLUDE,
      limit: Math.min(Number(limit), 50),
      offset: Number(offset),
      order:  [[sortField, sortOrder]],
      distinct: true,
    });

    res.json({ total: count, limit: Math.min(Number(limit), 50), offset: Number(offset), items: rows });
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id, { include: TUTOR_INCLUDE });
    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });
    res.json(tutor);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'subjectIds', 'subjectId', false);
    const { name, bio, hourlyRate, city, experienceYears, photoUrl, phone, userId } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
    if (!userId)       return res.status(400).json({ error: 'userId is required' });

    const tutor = await sequelize.transaction(async transaction => {
      const record = await Tutor.create({ name: name.trim(), bio, hourlyRate, city, experienceYears, photoUrl, phone, userId }, { transaction });
      if (relationIds !== undefined) await record.setSubjects(relationIds, { transaction });
      return record;
    });
    const result = await Tutor.findByPk(tutor.id, { include: TUTOR_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'subjectIds', 'subjectId');
    const tutor = await Tutor.findByPk(req.params.id);
    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });

    const allowed = ['name','bio','hourlyRate','city','experienceYears','photoUrl','phone','isActive'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await sequelize.transaction(async transaction => {
      await tutor.reload({ transaction, lock: transaction.LOCK.UPDATE });
      await tutor.update(updates, { transaction });
      if (relationIds !== undefined) await tutor.setSubjects(relationIds, { transaction });
    });

    const result = await Tutor.findByPk(tutor.id, { include: TUTOR_INCLUDE });
    res.json(result);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id);
    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });
    await tutor.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
