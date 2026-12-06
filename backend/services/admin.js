'use strict';

const { integer } = require('./input');

const { Op } = require('sequelize');
const {
  User,
  Tutor,
  Student,
  Subject,
  Lesson,
  Material,
  Booking,
  sequelize,
} = require('../models');
const { fail } = require('./auth');
const roles = ['admin', 'tutor', 'student', 'parent'];
const userFields = [
  'id',
  'name',
  'email',
  'role',
  'isActive',
  'mfaEnabled',
  'createdAt',
  'updatedAt',
];

function problem(code, status = 400) {
  return Object.assign(fail(code, status), { code });
}

function object(body, keys) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !keys.includes(key))
  )
    throw problem('ADMIN_INVALID_INPUT');
}

function id(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || !integer(value)) throw problem('ADMIN_INVALID_INPUT');

  return Number(value);
}

function pattern(value) {
  return `%${value.replace(/[\\%_]/g, '\\$&')}%`;
}

function query(raw, allowed = []) {
  if (
    Object.keys(raw).some((key) => !['search', 'limit', 'offset', ...allowed].includes(key)) ||
    Object.values(raw).some((value) => typeof value !== 'string')
  )
    throw problem('ADMIN_INVALID_INPUT');

  const search = (raw.search || '').trim();

  if (search.length > 120) throw problem('ADMIN_INVALID_INPUT');

  const limit = raw.limit === undefined ? 20 : id(raw.limit);
  const offset = raw.offset === undefined ? 0 : Number(raw.offset);

  if (
    limit > 100 ||
    !/^\d+$/.test(String(raw.offset ?? 0)) ||
    !Number.isSafeInteger(offset) ||
    offset > 1000000
  )
    throw problem('ADMIN_INVALID_INPUT');

  return { search, limit, offset };
}

function unchanged(record, expected) {
  if (expected === undefined) return;

  if (typeof expected !== 'string' || !Number.isFinite(Date.parse(expected)))
    throw problem('ADMIN_INVALID_INPUT');

  if (+record.updatedAt !== Date.parse(expected)) throw problem('ADMIN_STALE_RECORD', 409);
}

async function updateUser(actorId, userId, body) {
  object(body, ['name', 'role', 'isActive', 'expectedUpdatedAt']);

  if (!Object.keys(body).some((key) => ['name', 'role', 'isActive'].includes(key)))
    throw problem('ADMIN_INVALID_INPUT');

  if (
    body.name !== undefined &&
    (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 255)
  )
    throw problem('ADMIN_INVALID_INPUT');

  if (
    (body.role !== undefined && !roles.includes(body.role)) ||
    (body.isActive !== undefined && typeof body.isActive !== 'boolean')
  )
    throw problem('ADMIN_INVALID_INPUT');

  const result = await sequelize.transaction(async (transaction) => {
    // Serialize administrative account changes, including two admins changing each other.
    await sequelize.query('SELECT pg_advisory_xact_lock(1280012)', {
      transaction,
    });

    const actor = await User.findByPk(actorId, { transaction });

    if (!actor?.isActive || actor.role !== 'admin') throw problem('ADMIN_FORBIDDEN', 403);

    const user = await User.findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!user) throw problem('ADMIN_NOT_FOUND', 404);

    unchanged(user, body.expectedUpdatedAt);

    const role = body.role ?? user.role;
    const active = body.isActive ?? user.isActive;

    if (user.id === actorId && (!active || role !== 'admin'))
      throw problem('ADMIN_SELF_PROTECTED', 409);

    if (
      user.role === 'admin' &&
      user.isActive &&
      (!active || role !== 'admin') &&
      (await User.count({
        where: { role: 'admin', isActive: true },
        transaction,
      })) <= 1
    )
      throw problem('ADMIN_LAST_ADMIN', 409);

    const revoked = role !== user.role || active !== user.isActive;
    const updates = {
      role,
      isActive: active,
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(revoked
        ? {
            tokenVersion: sequelize.literal('"tokenVersion" + 1'),
            refreshToken: null,
            mfaChallengeHash: null,
            mfaChallengeExpiresAt: null,
            mfaPendingSecret: null,
          }
        : {}),
    };

    await user.update(updates, { transaction });
    if (revoked)
      await require('./notifications').accountChanged(
        user.id,
        'role_updated',
        +user.updatedAt,
        transaction
      );
    // Preserve former profiles and their lesson/parent links when changing a role.
    for (const [target, Model] of [
      ['tutor', Tutor],
      ['student', Student],
    ]) {
      let profile = await Model.findOne({
        where: { userId: user.id },
        transaction,
      });

      if (role === target && !profile)
        profile = await Model.create(
          { userId: user.id, name: user.name || user.email },
          { transaction }
        );

      if (profile && body.name !== undefined)
        await profile.update({ name: user.name }, { transaction });
    }

    return {
      user: await User.findByPk(user.id, {
        attributes: userFields,
        transaction,
      }),
      revoked,
    };
  });

  if (result.revoked)
    await require('../realtime/events').publish('user:access-revoked', {
      userId,
    });

  return result.user;
}

function subjectBody(body, create) {
  object(body, ['name', 'description', 'iconName', 'expectedUpdatedAt']);

  const updates = {};

  if (create || body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 255)
      throw problem('ADMIN_INVALID_INPUT');

    updates.name = body.name.trim();
  }

  if (body.description !== undefined) {
    if (
      body.description !== null &&
      (typeof body.description !== 'string' || body.description.length > 5000)
    )
      throw problem('ADMIN_INVALID_INPUT');

    updates.description = body.description?.trim() || null;
  }

  if (body.iconName !== undefined) {
    if (
      body.iconName !== null &&
      (typeof body.iconName !== 'string' ||
        body.iconName.length > 60 ||
        !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(body.iconName))
    )
      throw problem('ADMIN_INVALID_INPUT');

    updates.iconName = body.iconName || 'book';
  }

  if (!Object.keys(updates).length) throw problem('ADMIN_INVALID_INPUT');

  return updates;
}

async function saveSubject(subjectId, body) {
  const updates = subjectBody(body, !subjectId);

  try {
    return await sequelize.transaction(async (transaction) => {
      if (!subjectId) return Subject.create(updates, { transaction });

      const subject = await Subject.findByPk(subjectId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!subject) throw problem('ADMIN_NOT_FOUND', 404);

      unchanged(subject, body.expectedUpdatedAt);

      return subject.update(updates, { transaction });
    });
  } catch (e) {
    if (e.name === 'SequelizeUniqueConstraintError') throw problem('SUBJECT_DUPLICATE', 409);

    throw e;
  }
}

async function removeSubject(subjectId) {
  await sequelize.transaction(async (transaction) => {
    const subject = await Subject.findByPk(subjectId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!subject) throw problem('ADMIN_NOT_FOUND', 404);

    const counts = await Promise.all(
      [Lesson, Material, Booking, sequelize.models.TutorSubjects].map((Model) =>
        Model.count({ where: { subjectId }, transaction })
      )
    );

    if (counts.some(Boolean)) throw problem('SUBJECT_IN_USE', 409);

    await subject.destroy({ transaction });
  });
}

module.exports = {
  roles,
  userFields,
  problem,
  object,
  id,
  query,
  pattern,
  updateUser,
  saveSubject,
  removeSubject,
};
