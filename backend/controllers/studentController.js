'use strict';

const { httpError } = require('../services/errors');

const { scope } = require('../middleware/access');
const { Student, User, sequelize } = require('../models');
const { ids } = require('./relations');

const STUDENT_INCLUDE = [
  {
    model: User,
    as: 'parents',
    attributes: ['id', 'email'],
    through: { attributes: [] },
  },
  { model: User, as: 'user', attributes: ['id', 'email', 'avatarUrl'] },
];

exports.getAll = async (req, res, next) => {
  try {
    const students = await Student.findAll({
      where: scope(req),
      include: STUDENT_INCLUDE,
      order: [['name', 'ASC']],
    });

    res.json(students);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const student = await Student.findByPk(req.params.id, {
      include: STUDENT_INCLUDE,
    });

    if (!student) return res.status(404).json({ error: 'Student not found' });

    res.json(student);
  } catch (err) {
    next(err);
  }
};

exports.create = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'parentIds', 'parentId', false);
    const { name, grade, phone, goal, userId } = req.body;

    if (!name?.trim()) return res.status(400).json({ error: 'name is required' });

    if (!userId) return res.status(400).json({ error: 'userId is required' });

    const student = await sequelize.transaction(async (transaction) => {
      const record = await Student.create(
        { name: name.trim(), grade, phone, goal, userId },
        { transaction }
      );

      if (relationIds !== undefined) {
        if (
          (await User.count({
            where: { id: relationIds, role: 'parent' },
            transaction,
          })) !== relationIds.length
        )
          throw httpError('All parentIds must reference parents', 400);

        await record.setParents(relationIds, { transaction });
      }

      return record;
    });
    const result = await Student.findByPk(student.id, {
      include: STUDENT_INCLUDE,
    });

    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
};

exports.update = async (req, res, next) => {
  try {
    const relationIds = ids(req.body, 'parentIds', 'parentId');
    const student = await Student.findByPk(req.params.id);

    if (!student) return res.status(404).json({ error: 'Student not found' });

    const allowed = ['name', 'grade', 'phone', 'goal'];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );

    await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(student.userId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      await require('../services/profileIdentity').synchronize(
        user,
        { name: updates.name },
        transaction
      );
      await student.reload({ transaction, lock: transaction.LOCK.UPDATE });

      if (updates.name !== undefined) updates.name = user.name;

      await student.update(updates, { transaction });

      if (relationIds !== undefined) {
        if (
          (await User.count({
            where: { id: relationIds, role: 'parent' },
            transaction,
          })) !== relationIds.length
        )
          throw httpError('All parentIds must reference parents', 400);

        await student.setParents(relationIds, { transaction });
      }
    });

    const result = await Student.findByPk(student.id, {
      include: STUDENT_INCLUDE,
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
};

exports.remove = async (req, res, next) => {
  try {
    const student = await Student.findByPk(req.params.id);

    if (!student) return res.status(404).json({ error: 'Student not found' });

    await sequelize.transaction(async (transaction) => {
      await student.reload({ transaction, lock: transaction.LOCK.UPDATE });

      if (await student.countLessons({ transaction }))
        throw httpError(
          'Student has lessons; remove lesson associations before deleting the profile',
          409
        );

      await student.destroy({ transaction });
    });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};
