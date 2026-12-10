'use strict';

const { sequelize, LessonBoardItem } = require('../models');
const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const { run, sqlId } = require('./documentValidation');
const { boardImage } = require('../storage/lessonImages');
const events = require('../realtime/events');

const MAX_ITEMS = 500;
const MAX_PHOTOS = 12;
const metadata = ['id', 'authorId', 'kind', 'content'];
// Keep the original rectangle at [0, 1] so existing drawings retain their positions.
const BOARD_MIN = -2;
const BOARD_MAX = 3;
const coordinate = (value) => Number.isFinite(value) && value >= BOARD_MIN && value <= BOARD_MAX;
const publish = (lessonId) => events.publish('lesson:board-updated', { lessonId });
const serialize = (item) => ({
  id: item.id,
  authorId: item.authorId,
  kind: item.kind,
  content: item.content,
});

async function editable(req, transaction) {
  const lesson = await lessonAccess(req.user, req.lessonId, true, transaction);

  if (lesson.status !== 'planned') throw fail('Lesson is not planned', 409);
}

async function add(req, kind, content, image) {
  return sequelize.transaction(async (transaction) => {
    await editable(req, transaction);

    const where = { lessonId: req.lessonId };
    if ((await LessonBoardItem.count({ where, transaction })) >= MAX_ITEMS)
      throw fail('Board is full', 409);
    if (
      kind === 'image' &&
      (await LessonBoardItem.count({ where: { ...where, kind }, transaction })) >= MAX_PHOTOS
    )
      throw fail('Photo limit reached', 409);

    return LessonBoardItem.create(
      { ...where, authorId: req.user.id, kind, content, image },
      { transaction }
    );
  });
}

exports.list = run(async (req, res) => {
  const items = await LessonBoardItem.findAll({
    where: { lessonId: req.lessonId },
    attributes: metadata,
    order: [['id', 'ASC']],
  });

  res.json(items);
});

exports.stroke = run(async (req, res) => {
  const { color, width, points } = req.body;

  if (
    !['#24272f', '#215cba', '#ad284c', '#12704c'].includes(color) ||
    ![3, 7, 12].includes(width) ||
    !Array.isArray(points) ||
    !points.length ||
    points.length > 128 ||
    points.some((point) => !Array.isArray(point) || point.length !== 2 || !point.every(coordinate))
  )
    throw fail('Invalid board stroke', 400);

  const item = await add(req, 'stroke', { color, width, points });
  await publish(req.lessonId);
  res.status(201).json(serialize(item));
});

exports.image = run(async (req, res) => {
  const x = Number(req.body.x);
  const y = Number(req.body.y);

  if (!req.file || !req.body.x || !req.body.y || !coordinate(x) || !coordinate(y))
    throw fail('Invalid board photo or position', 400);

  const { data, info } = await boardImage(req.file);
  const ratio = info.width / info.height;
  const width = Math.min(0.55, (0.65 * ratio) / (16 / 9));
  const height = (width * (16 / 9)) / ratio;
  const item = await add(
    req,
    'image',
    {
      x: Math.max(BOARD_MIN, Math.min(BOARD_MAX - width, x - width / 2)),
      y: Math.max(BOARD_MIN, Math.min(BOARD_MAX - height, y - height / 2)),
      width,
      height,
    },
    data
  );

  await publish(req.lessonId);
  res.status(201).json(serialize(item));
});

exports.photo = run(async (req, res) => {
  const where = { lessonId: req.lessonId, id: sqlId(req.params.itemId), kind: 'image' };
  const item = await LessonBoardItem.findOne({ where, attributes: ['image'] });

  if (!item) throw fail('Board photo not found', 404);

  res.type('image/webp').send(item.image);
});

exports.remove = run(async (req, res) => {
  const id = sqlId(req.params.itemId);

  await sequelize.transaction(async (transaction) => {
    await editable(req, transaction);

    const deleted = await LessonBoardItem.destroy({
      where: {
        id,
        lessonId: req.lessonId,
        ...(req.user.role === 'student' && { authorId: req.user.id }),
      },
      transaction,
    });

    if (!deleted) throw fail('Board item not found', 404);
  });

  await publish(req.lessonId);
  res.status(204).end();
});
