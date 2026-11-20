'use strict';
const { Op } = require('sequelize');
const { Tutor, Subject, User } = require('../models');

const TUTOR_INCLUDE = [
  { model: Subject, as: 'subject', attributes: ['id', 'name', 'iconName'] },
  { model: User,    as: 'user',    attributes: ['id', 'email', 'avatarUrl'] },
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
    if (subjectId) where.subjectId = parseInt(subjectId);
    if (search)    where.name   = { [Op.iLike]: `%${search}%` };

    const ALLOWED_SORT = ['rating', 'hourlyRate', 'experienceYears', 'reviewCount'];
    const sortField = ALLOWED_SORT.includes(sort) ? sort : 'rating';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const { count, rows } = await Tutor.findAndCountAll({
      where,
      include: TUTOR_INCLUDE,
      limit:  Math.min(parseInt(limit)  || 12, 50),
      offset: Math.max(parseInt(offset) || 0,  0),
      order:  [[sortField, sortOrder]],
      distinct: true,
    });

    res.json({ total: count, limit: parseInt(limit), offset: parseInt(offset), items: rows });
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
    const { name, bio, hourlyRate, city, experienceYears, photoUrl, phone, subjectId, userId } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
    if (!userId)       return res.status(400).json({ error: 'userId is required' });

    const tutor = await Tutor.create({ name: name.trim(), bio, hourlyRate, city, experienceYears, photoUrl, phone, subjectId, userId });
    const result = await Tutor.findByPk(tutor.id, { include: TUTOR_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const tutor = await Tutor.findByPk(req.params.id);
    if (!tutor) return res.status(404).json({ error: 'Tutor not found' });

    const allowed = ['name','bio','hourlyRate','city','experienceYears','photoUrl','phone','subjectId','isActive'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await tutor.update(updates);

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
