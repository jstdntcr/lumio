'use strict';

const { Tutor, Student } = require('../models');
const { fail } = require('./auth');

function image(value) {
  if (value === null || value === '') return null;
  if (typeof value === 'string' && /^\/api\/avatars\/[1-9]\d*-[-a-f0-9]{36}\.webp$/.test(value))
    return value;

  let url;

  try {
    url = new URL(value);
  } catch {
    throw fail('Invalid image URL', 400);
  }

  if (
    typeof value !== 'string' ||
    value.length > 255 ||
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw fail('Invalid image URL', 400);

  return value;
}
// Callers lock User first, so all profile routes use the same lock order.
async function synchronize(user, changes, transaction) {
  const updates = {};

  if (changes.name !== undefined) {
    if (typeof changes.name !== 'string' || !changes.name.trim() || changes.name.length > 255)
      throw fail('Invalid name', 400);

    updates.name = changes.name.trim();
  }

  if (changes.avatarUrl !== undefined) updates.avatarUrl = image(changes.avatarUrl);

  if (!Object.keys(updates).length) return;

  await user.update(updates, { transaction });

  if (updates.name !== undefined) {
    await Tutor.update({ name: updates.name }, { where: { userId: user.id }, transaction });
    await Student.update({ name: updates.name }, { where: { userId: user.id }, transaction });
  }

  if (updates.avatarUrl !== undefined)
    await Tutor.update(
      { photoUrl: updates.avatarUrl },
      { where: { userId: user.id }, transaction }
    );
}

module.exports = { synchronize, image };
