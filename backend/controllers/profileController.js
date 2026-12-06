'use strict';

const { User, Tutor, Student, Subject, sequelize } = require('../models');
const { fail, safeUser } = require('../services/auth');
const text = (value, max, required = false) => {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw fail('Invalid profile field', 400);

  return value.trim() || null;
};
const { image, synchronize } = require('../services/profileIdentity');

exports.get = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'private, no-store').json({
      user: safeUser(req.user),
      student:
        req.user.role === 'student'
          ? await Student.findOne({ where: { userId: req.user.id } })
          : null,
      tutor:
        req.user.role === 'tutor'
          ? await Tutor.findOne({
              where: { userId: req.user.id },
              include: [{ model: Subject, as: 'subjects', through: { attributes: [] } }],
            })
          : null,
    });
  } catch (error) {
    next(error);
  }
};

exports.update = async (req, res, next) => {
  try {
    const body = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw fail('Invalid profile', 400);

    const updates = {};

    if (body.name !== undefined) updates.name = text(body.name, 255, true);

    if (body.avatarUrl !== undefined) updates.avatarUrl = image(body.avatarUrl);

    if (body.locale !== undefined) {
      if (!['ru', 'en', 'be'].includes(body.locale)) throw fail('Invalid locale', 400);

      updates.locale = body.locale;
    }

    if (body.currency !== undefined) {
      if (!['BYN', 'USD', 'RUB', 'EUR'].includes(body.currency))
        throw fail('Invalid currency', 400);

      updates.currency = body.currency;
    }

    const profile = body.profile === undefined ? {} : body.profile;
    if (profile?.phone !== undefined && !require('../services/input').phone(profile.phone))
      throw fail('Invalid phone number', 400);

    if (!profile || typeof profile !== 'object' || Array.isArray(profile))
      throw fail('Invalid profile', 400);

    await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(req.user.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      await user.update(updates, { transaction });
      await synchronize(user, updates, transaction);

      const Model = user.role === 'tutor' ? Tutor : user.role === 'student' ? Student : null;

      if (!Model && Object.keys(profile).length) throw fail('Role has no teaching profile', 400);

      if (Model) {
        const record = await Model.findOne({
          where: { userId: user.id },
          transaction,
          lock: transaction.LOCK.UPDATE,
        });

        if (!record) throw fail('Profile not found', 404);

        const fields = {};

        if (updates.name) fields.name = updates.name;

        for (const key of user.role === 'tutor' ? ['bio', 'city', 'phone'] : ['phone', 'goal'])
          if (profile[key] !== undefined)
            fields[key] = text(profile[key], key === 'bio' ? 10000 : key === 'goal' ? 2000 : 255);

        for (const key of user.role === 'tutor' ? ['hourlyRate', 'experienceYears'] : ['grade'])
          if (profile[key] !== undefined) {
            const n = profile[key];

            if (
              n !== null &&
              (!Number.isInteger(n) ||
                n < (key === 'grade' ? 1 : 0) ||
                n > (key === 'grade' ? 11 : key === 'experienceYears' ? 80 : 1000000))
            )
              throw fail('Invalid profile number', 400);

            fields[key] = n;
          }

        if (user.role === 'tutor' && body.avatarUrl !== undefined)
          fields.photoUrl = updates.avatarUrl;

        await record.update(fields, { transaction });

        if (user.role === 'tutor' && profile.subjectIds !== undefined) {
          const ids = require('./relations').ids(profile, 'subjectIds');

          if (
            !ids.length ||
            (await Subject.count({ where: { id: ids }, transaction })) !== ids.length
          )
            throw fail('Choose existing subjects', 400);

          await record.setSubjects(ids, { transaction });
        }

        if (user.role === 'tutor' && record.onboardingRequired && Object.keys(profile).length) {
          if (!record.city?.trim() || !(await record.countSubjects({ transaction })))
            throw fail('Choose subjects and enter your city', 400);

          await record.update({ onboardingRequired: false, isActive: true }, { transaction });
        }
      }
    });
    await req.user.reload();
    res.set('Cache-Control', 'private, no-store').json(safeUser(req.user));
  } catch (error) {
    next(error);
  }
};
