'use strict';

const { createHmac, randomUUID, timingSafeEqual } = require('node:crypto');
const bcrypt = require('bcrypt');
const { Op } = require('sequelize');
const { EmailOutbox, PendingRegistration, Subject, User, sequelize } = require('../models');
const { fail } = require('./auth');
const config = require('../config/auth');

const linkLifetime = 24 * 60 * 60 * 1000;
const cooldown = 60 * 1000;
const maxPerDay = 5;
const enabled = () => process.env.REQUIRE_EMAIL_VERIFICATION === 'true';
const mode = 'email_verification';

function signature(row) {
  return createHmac('sha256', config().secret)
    .update(`lumio:registration:${row.id}:${row.nonce}`)
    .digest('base64url');
}

async function start(data) {
  if (!require('./mail').configuration()) throw fail('Registration mail unavailable', 503);

  await sequelize.transaction(async (transaction) => {
    await sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:email), 18)', {
      replacements: { email: data.email },
      transaction,
    });
    if (
      await User.findOne({
        where: sequelize.where(sequelize.fn('lower', sequelize.col('email')), data.email),
        transaction,
      })
    )
      throw fail('Email already registered', 409);

    const row = await PendingRegistration.findOne({
      where: { email: data.email },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    const now = Date.now();
    const inWindow = row && now - +row.windowStartedAt < linkLifetime;

    if (row && (now - +row.sentAt < cooldown || (inWindow && row.sendCount >= maxPerDay))) return;

    if (
      data.subjectIds?.length &&
      (await Subject.count({ where: { id: data.subjectIds }, transaction })) !==
        data.subjectIds.length
    )
      throw fail('Invalid subjects', 400);

    const values = {
      data,
      nonce: randomUUID(),
      sendCount: inWindow ? row.sendCount + 1 : 1,
      windowStartedAt: inWindow ? row.windowStartedAt : new Date(now),
      sentAt: new Date(now),
      expiresAt: new Date(now + linkLifetime),
    };
    const pending = row
      ? await row.update(values, { transaction })
      : await PendingRegistration.create(
          { id: randomUUID(), email: data.email, ...values },
          { transaction }
        );

    await EmailOutbox.create(
      {
        pendingRegistrationId: pending.id,
        kind: mode,
        eventKey: `registration:${pending.id}:${pending.nonce}`,
        payload: { nonce: pending.nonce },
      },
      { transaction }
    );
  });
}

async function confirm(token, password, create) {
  const match = typeof token === 'string' && /^([a-f0-9-]{36})\.([\w-]{43})$/.exec(token);
  if (!match || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(match[1]))
    throw fail('Invalid or expired verification link', 400);

  return sequelize.transaction(async (transaction) => {
    const row = await PendingRegistration.findByPk(match[1], {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (
      !row ||
      +row.expiresAt <= Date.now() ||
      !timingSafeEqual(Buffer.from(signature(row)), Buffer.from(match[2]))
    )
      throw fail('Invalid or expired verification link', 400);

    if (
      typeof password !== 'string' ||
      Buffer.byteLength(password) > 72 ||
      !(await bcrypt.compare(password, row.data.passwordHash))
    )
      throw fail('Incorrect registration password', 422);

    const user = await create(row.data, transaction);
    await row.destroy({ transaction });
    return user;
  });
}

async function delivery(job) {
  const row = await PendingRegistration.findByPk(job.pendingRegistrationId, {
    attributes: ['id', 'email', 'data', 'nonce', 'expiresAt'],
  });
  if (!row || +row.expiresAt <= Date.now() || row.nonce !== job.payload.nonce) return null;

  return {
    user: { email: row.email, locale: row.data.locale },
    context: {
      path: `/auth/verify-email#token=${row.id}.${signature(row)}`,
      action: 'verification_prompt',
    },
  };
}

const prune = () => PendingRegistration.destroy({ where: { expiresAt: { [Op.lt]: new Date() } } });

module.exports = { mode, enabled, start, confirm, delivery, prune };
