'use strict';

const { Review } = require('../mongo');
const { Tutor, Student, Lesson } = require('../models');
const { fail } = require('../services/auth');
const reviews = require('../services/reviews');
const v = require('./documentValidation');

async function tutor(req) {
  const id = v.sqlId(req.params.tutorId);
  const result = await Tutor.findByPk(id);

  if (!result) throw fail('Tutor not found', 404);

  return result;
}

async function review(req) {
  const item = await Review.findById(v.mongoId(req.params.reviewId));

  if (!item) throw fail('Review not found', 404);
  // Hide orphaned documents after a PostgreSQL tutor deletion.
  if (!(await Tutor.findByPk(item.tutorId))) throw fail('Tutor not found', 404);

  return item;
}

exports.list = v.run(async (req, res) => {
  const t = await tutor(req);
  const { limit, before } = v.page(req.query);
  const sort = req.query.sort || 'newest';

  if (!['newest', 'oldest', 'highest', 'lowest'].includes(sort))
    throw fail('Invalid review sort', 400);

  let cursor = before ? { _id: { [sort === 'oldest' ? '$gt' : '$lt']: before } } : {};

  if (before && ['highest', 'lowest'].includes(sort)) {
    const pivot = await Review.findOne({ _id: before, tutorId: t.id }).lean();

    if (!pivot) throw fail('Review cursor no longer exists', 400);

    cursor = {
      $or: [
        { rating: { [sort === 'highest' ? '$lt' : '$gt']: pivot.rating } },
        { rating: pivot.rating, _id: { $lt: before } },
      ],
    };
  }

  const order =
    sort === 'oldest'
      ? { _id: 1 }
      : sort === 'highest'
        ? { rating: -1, _id: -1 }
        : sort === 'lowest'
          ? { rating: 1, _id: -1 }
          : { _id: -1 };
  const rows = await Review.find({ tutorId: t.id, ...cursor })
    .sort(order)
    .limit(limit + 1)
    .lean();
  const more = rows.length > limit;
  const items = rows.slice(0, limit);

  res.json({
    items,
    nextCursor: more ? String(items[items.length - 1]._id) : null,
    ...(await reviews.stats(t.id)),
  });
});

exports.create = v.run(async (req, res) => {
  const t = await tutor(req);

  if (req.user.role !== 'student') throw fail('Only students may write reviews', 403);

  const student = await Student.findOne({ where: { userId: req.user.id } });

  if (
    !student ||
    !(await Lesson.findOne({
      where: { tutorId: t.id, status: 'done' },
      include: [
        {
          model: Student,
          as: 'students',
          where: { id: student.id },
          attributes: [],
        },
      ],
    }))
  )
    throw fail('A completed lesson with this tutor is required', 403);

  const rating = v.rating(req.body.rating);
  const comment = v.text(req.body.comment, 5000);
  const result = await reviews.mutate(t.id, () =>
    Review.create({
      tutorId: t.id,
      studentId: student.id,
      authorId: req.user.id,
      authorName: student.name,
      rating,
      comment,
    })
  );

  res.status(201).json(result);
});

exports.update = v.run(async (req, res) => {
  const item = await review(req);

  if (item.authorId !== req.user.id || req.user.role !== 'student') throw fail('Forbidden', 403);

  const updates = {};

  if (req.body.rating !== undefined) updates.rating = v.rating(req.body.rating);

  if (req.body.comment !== undefined) updates.comment = v.text(req.body.comment, 5000);

  if (!Object.keys(updates).length) throw fail('rating or comment is required', 400);

  const result = await reviews.mutate(item.tutorId, async () => {
    const changed = await Review.findOneAndUpdate(
      { _id: item.id, authorId: req.user.id },
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );

    if (!changed) throw fail('Review not found', 404);

    return changed;
  });

  res.json(result);
});

exports.remove = v.run(async (req, res) => {
  const item = await review(req);

  if (req.user.role !== 'admin' && item.authorId !== req.user.id) throw fail('Forbidden', 403);

  await reviews.mutate(item.tutorId, async () => {
    if (!(await Review.deleteOne({ _id: item.id })).deletedCount)
      throw fail('Review not found', 404);
  });
  res.status(204).end();
});

exports.like = v.run(async (req, res) => {
  const item = await review(req);

  if (req.method === 'DELETE')
    await Review.updateOne({ _id: item.id }, { $pull: { likes: { userId: req.user.id } } });
  else
    await Review.updateOne(
      { _id: item.id, 'likes.userId': { $ne: req.user.id } },
      { $push: { likes: { userId: req.user.id, createdAt: new Date() } } }
    );

  const result = await Review.findById(item.id);

  if (!result) throw fail('Review not found', 404);

  res.json(result);
});

exports.reply = v.run(async (req, res) => {
  const item = await review(req);

  if (
    req.user.role !== 'tutor' ||
    !(await Tutor.findOne({ where: { id: item.tutorId, userId: req.user.id } }))
  )
    throw fail('Only this tutor may reply', 403);

  const text = v.text(req.body.text, 2000);
  const result = await Review.findOneAndUpdate(
    { _id: item.id, 'replies.99': { $exists: false } },
    {
      $push: {
        replies: {
          authorId: req.user.id,
          authorName: req.user.name || 'Репетитор',
          text,
          createdAt: new Date(),
        },
      },
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!result) throw fail('Reply limit reached or review removed', 409);

  res.status(201).json(result);
});

exports.removeReply = v.run(async (req, res) => {
  const item = await review(req);
  const reply = item.replies.id(v.mongoId(req.params.replyId));

  if (!reply) throw fail('Reply not found', 404);

  if (req.user.role !== 'admin' && reply.authorId !== req.user.id) throw fail('Forbidden', 403);

  await Review.updateOne({ _id: item.id }, { $pull: { replies: { _id: reply._id } } });
  res.status(204).end();
});

exports.mine = v.run(async (req, res) => {
  const t = await tutor(req);

  if (req.user.role !== 'student') throw fail('Only students have a student review', 403);

  res.json(await Review.findOne({ tutorId: t.id, authorId: req.user.id }).lean());
});
