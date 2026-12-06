'use strict';

const { Subject } = require('../models');

exports.getAll = async (_req, res, next) => {
  try {
    const subjects = await Subject.findAll({ order: [['name', 'ASC']] });

    res.json(subjects);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const subject = await Subject.findByPk(req.params.id);

    if (!subject) return res.status(404).json({ error: 'Subject not found' });

    res.json(subject);
  } catch (err) {
    next(err);
  }
};

const admin = require('../services/admin');
const fields = (body) =>
  Object.fromEntries(
    Object.entries(body).filter(([key]) => ['name', 'description', 'iconName'].includes(key))
  );
const legacyError = (error, next) => {
  if (error.code === 'SUBJECT_DUPLICATE') error.status = 400;

  next(error);
};

exports.create = async (req, res, next) => {
  try {
    res.status(201).json(await admin.saveSubject(null, fields(req.body)));
  } catch (error) {
    legacyError(error, next);
  }
};

exports.update = async (req, res, next) => {
  try {
    res.json(await admin.saveSubject(admin.id(req.params.id), fields(req.body)));
  } catch (error) {
    legacyError(error, next);
  }
};

exports.remove = async (req, res, next) => {
  try {
    await admin.removeSubject(admin.id(req.params.id));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
