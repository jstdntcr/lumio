'use strict';
const { Subject } = require('../models');

exports.getAll = async (_req, res, next) => {
  try {
    const subjects = await Subject.findAll({ order: [['name', 'ASC']] });
    res.json(subjects);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const subject = await Subject.findByPk(req.params.id);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });
    res.json(subject);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { name, description, iconName } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
    const subject = await Subject.create({ name: name.trim(), description, iconName });
    res.status(201).json(subject);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const subject = await Subject.findByPk(req.params.id);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });
    await subject.update(Object.fromEntries(Object.entries(req.body).filter(([k]) => ['name', 'description', 'iconName'].includes(k))));
    res.json(subject);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const subject = await Subject.findByPk(req.params.id);
    if (!subject) return res.status(404).json({ error: 'Subject not found' });
    await subject.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
