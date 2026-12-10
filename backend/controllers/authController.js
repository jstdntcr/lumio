'use strict';

const bcrypt = require('bcrypt');
const { User, Tutor, Student, sequelize } = require('../models');
const auth = require('../services/auth');
const cookies = require('../services/cookies');
const verification = require('../services/emailVerification');
const email = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const passwordOK = (value) =>
  typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72;
const publicRoles = ['student', 'tutor', 'parent'];

async function registrationData(body, googleId) {
  const normalized = email(body?.email);

  if (
    !/^\S+@\S+\.\S+$/.test(normalized) ||
    normalized.length > 254 ||
    typeof body.name !== 'string' ||
    !body.name.trim() ||
    body.name.length > 255 ||
    !publicRoles.includes(body.role) ||
    (!googleId && !passwordOK(body.password))
  )
    throw auth.fail('Invalid name, email, password or role', 400);

  if (
    (body.locale !== undefined && !['ru', 'en', 'be'].includes(body.locale)) ||
    (body.currency !== undefined && !['BYN', 'USD', 'RUB', 'EUR'].includes(body.currency))
  )
    throw auth.fail('Invalid preferences', 400);

  if (
    body.grade !== undefined &&
    body.grade !== '' &&
    (!Number.isInteger(body.grade) || body.grade < 1 || body.grade > 11)
  )
    throw auth.fail('Invalid grade', 400);

  if (body.goal !== undefined && (typeof body.goal !== 'string' || body.goal.length > 2000))
    throw auth.fail('Invalid goal', 400);

  const subjects =
    body.role === 'tutor' ? require('./relations').ids(body, 'subjectIds', 'subjectId') : undefined;

  if (
    body.role === 'tutor' &&
    !googleId &&
    (!subjects?.length || typeof body.city !== 'string' || !body.city.trim())
  )
    throw auth.fail('Choose subjects and enter your city', 400);

  if (
    body.role === 'tutor' &&
    body.city !== undefined &&
    (typeof body.city !== 'string' || body.city.length > 255)
  )
    throw auth.fail('Invalid city', 400);

  return {
    email: normalized,
    name: body.name.trim(),
    passwordHash: googleId ? null : await bcrypt.hash(body.password, 12),
    googleId,
    role: body.role,
    locale: body.locale,
    currency: body.currency,
    grade: body.grade || null,
    goal: body.goal?.trim() || null,
    city: body.role === 'tutor' ? body.city?.trim() : undefined,
    subjectIds: subjects,
  };
}

async function saveAccount(data, transaction) {
  const { grade, goal, city, subjectIds, ...account } = data;
  const user = await User.create(account, { transaction });

  if (user.role === 'student')
    await Student.create({ userId: user.id, name: user.name, grade, goal }, { transaction });

  if (user.role === 'tutor') {
    const onboardingRequired = !!account.googleId && (!subjectIds?.length || !city);
    const tutor = await Tutor.create(
      {
        userId: user.id,
        name: user.name,
        city,
        onboardingRequired,
        isActive: !onboardingRequired,
      },
      { transaction }
    );

    if (subjectIds) await tutor.setSubjects(subjectIds, { transaction });
  }

  await require('../services/notifications').accountChanged(
    user.id,
    'registered',
    user.id,
    transaction
  );
  return user;
}

async function createAccount(body, googleId) {
  const data = await registrationData(body, googleId);
  return sequelize.transaction((transaction) => saveAccount(data, transaction));
}

exports.createAccount = createAccount;

exports.register = async (req, res, next) => {
  try {
    if (verification.enabled()) {
      await verification.start(await registrationData(req.body));
      return res.status(202).json({ emailVerificationRequired: true });
    }

    const user = await createAccount(req.body);
    res.status(201);
    cookies.login(res, await require('../services/mfa').login(user.id));
  } catch (e) {
    if (e.name === 'SequelizeUniqueConstraintError') e = auth.fail('Email already registered', 409);

    next(e);
  }
};

exports.confirmRegistration = async (req, res, next) => {
  try {
    const user = await verification.confirm(req.body?.token, req.body?.password, saveAccount);
    await auth.revoke(cookies.get(req, 'lumio_refresh'));
    res.status(201);
    cookies.login(res, await require('../services/mfa').login(user.id));
  } catch (e) {
    if (e.name === 'SequelizeUniqueConstraintError') e = auth.fail('Email already registered', 409);
    next(e);
  }
};

exports.login = async (req, res, next) => {
  try {
    const normalized = email(req.body.email);
    const user = await User.scope('withSecrets').findOne({
      where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), normalized),
    });
    const valid =
      passwordOK(req.body.password) &&
      (await bcrypt.compare(
        req.body.password,
        user?.passwordHash || '$2b$12$C6UzMDM.H6dfI/f/IKcEe.5Z5JK9J.vA4T3fP0o7V9r9A.Y8A8R6e'
      ));

    if (!valid || !user || !user.isActive) throw auth.fail('Invalid email or password');

    await auth.revoke(cookies.get(req, 'lumio_refresh'));
    cookies.login(res, await require('../services/mfa').login(user.id));
  } catch (e) {
    next(e);
  }
};

exports.refresh = async (req, res, next) => {
  try {
    cookies.send(res, await auth.rotate(cookies.get(req, 'lumio_refresh')));
  } catch (e) {
    next(e);
  }
};

exports.logout = async (req, res, next) => {
  try {
    await auth.revoke(cookies.get(req, 'lumio_refresh'));
    cookies.clear(res, 'lumio_refresh');
    res.status(204).end();
  } catch (e) {
    next(e);
  }
};

exports.me = (req, res) => res.json(auth.safeUser(req.user));
