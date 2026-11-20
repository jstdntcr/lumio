'use strict';
const { Student, User } = require('../models');

const STUDENT_INCLUDE = [
  { model: User, as: 'user', attributes: ['id', 'email', 'avatarUrl'] },
];

exports.getAll = async (_req, res, next) => {
  try {
    const students = await Student.findAll({ include: STUDENT_INCLUDE, order: [['name', 'ASC']] });
    res.json(students);
  } catch (err) { next(err); }
};

exports.getOne = async (req, res, next) => {
  try {
    const student = await Student.findByPk(req.params.id, { include: STUDENT_INCLUDE });
    if (!student) return res.status(404).json({ error: 'Student not found' });
    res.json(student);
  } catch (err) { next(err); }
};

exports.create = async (req, res, next) => {
  try {
    const { name, grade, phone, goal, userId, parentId } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
    if (!userId)       return res.status(400).json({ error: 'userId is required' });

    const student = await Student.create({ name: name.trim(), grade, phone, goal, userId, parentId });
    const result = await Student.findByPk(student.id, { include: STUDENT_INCLUDE });
    res.status(201).json(result);
  } catch (err) { next(err); }
};

exports.update = async (req, res, next) => {
  try {
    const student = await Student.findByPk(req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found' });

    const allowed = ['name', 'grade', 'phone', 'goal', 'parentId'];
    const updates = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
    await student.update(updates);

    const result = await Student.findByPk(student.id, { include: STUDENT_INCLUDE });
    res.json(result);
  } catch (err) { next(err); }
};

exports.remove = async (req, res, next) => {
  try {
    const student = await Student.findByPk(req.params.id);
    if (!student) return res.status(404).json({ error: 'Student not found' });
    await student.destroy();
    res.status(204).end();
  } catch (err) { next(err); }
};
