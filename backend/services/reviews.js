'use strict';

const { Review } = require('../mongo');
const { Tutor, sequelize } = require('../models');
const { fail } = require('./auth');

async function stats(tutorId) {
  const [result] = await Review.aggregate([
    { $match: { tutorId } },
    {
      $group: {
        _id: null,
        rating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  return {
    rating: result ? Math.round(result.rating * 100) / 100 : 0,
    reviewCount: result?.reviewCount || 0,
  };
}

async function mutate(tutorId, operation) {
  // Serialize all review mutations for one tutor, including projection rebuilds.
  return sequelize.transaction(async (transaction) => {
    const tutor = await Tutor.findByPk(tutorId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!tutor) throw fail('Tutor not found', 404);

    const result = await operation();

    await tutor.update(await stats(tutorId), { transaction });

    return result;
  });
}

async function syncAll() {
  const tutors = await Tutor.findAll({ attributes: ['id'] });

  for (const tutor of tutors) await mutate(tutor.id, async () => null);
}

module.exports = { stats, mutate, syncAll };
