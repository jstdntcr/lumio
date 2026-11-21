'use strict';
const bcrypt = require('bcrypt');
const { User, Tutor, Student, sequelize } = require('../models');
const auth = require('../services/auth');
const cookies = require('../services/cookies');
const email = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const passwordOK = value => typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72;
const publicRoles = ['student','tutor','parent'];
async function createAccount(body, googleId) {
  const normalized = email(body.email);
  if (!/^\S+@\S+\.\S+$/.test(normalized) || normalized.length > 254 || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 255 || !publicRoles.includes(body.role) || (!googleId && !passwordOK(body.password))) throw auth.fail('Invalid name, email, password or role', 400);
  const passwordHash = googleId ? null : await bcrypt.hash(body.password, 12);
  return sequelize.transaction(async transaction => {
    const user = await User.create({ email: normalized, name: body.name.trim(), passwordHash, googleId, role: body.role }, { transaction });
    if (user.role === 'student') await Student.create({ userId: user.id, name: user.name }, { transaction });
    if (user.role === 'tutor') {
      if (body.city !== undefined && (typeof body.city !== 'string' || body.city.length > 255)) throw auth.fail('Invalid city', 400);
      const tutor = await Tutor.create({ userId: user.id, name: user.name, city: body.city }, { transaction });
      const subjects = require('./relations').ids(body, 'subjectIds', 'subjectId');
      if (subjects) await tutor.setSubjects(subjects, { transaction });
    }
    return user;
  });
}
exports.createAccount = createAccount;
exports.register = async (req, res, next) => {
  try {
    const user = await createAccount(req.body);
    res.status(201);
    cookies.send(res, await auth.loginSession(user.id));
  } catch (e) { if (e.name === 'SequelizeUniqueConstraintError') e = auth.fail('Email already registered', 409); next(e); }
};
exports.login = async (req, res, next) => {
  try {
    const normalized = email(req.body.email);
    const user = await User.scope('withSecrets').findOne({ where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), normalized) });
    const valid = passwordOK(req.body.password) && await bcrypt.compare(req.body.password, user?.passwordHash || '$2b$12$C6UzMDM.H6dfI/f/IKcEe.5Z5JK9J.vA4T3fP0o7V9r9A.Y8A8R6e');
    if (!valid || !user || !user.isActive) throw auth.fail('Invalid email or password');
    cookies.send(res, await auth.loginSession(user.id));
  } catch (e) { next(e); }
};
exports.refresh = async (req, res, next) => {
  try { cookies.send(res, await auth.rotate(cookies.get(req, 'lumio_refresh'))); } catch (e) { next(e); }
};
exports.logout = async (req, res, next) => {
  try {
    await auth.revoke(cookies.get(req, 'lumio_refresh'));
    res.clearCookie('lumio_refresh', cookies.options());
    res.status(204).end();
  } catch (e) { next(e); }
};
exports.me = (req, res) => res.json(auth.safeUser(req.user));
exports.profile = async (req, res, next) => {
  try {
    const { locale, currency } = req.body;
    if ((locale !== undefined && !['ru','en','be'].includes(locale)) || (currency !== undefined && !['BYN','USD','RUB','EUR'].includes(currency))) throw auth.fail('Invalid locale or currency', 400);
    const updates = {};
    if (locale !== undefined) updates.locale = locale;
    if (currency !== undefined) updates.currency = currency;
    await req.user.update(updates);
    res.json(auth.safeUser(req.user));
  } catch (e) { next(e); }
};
