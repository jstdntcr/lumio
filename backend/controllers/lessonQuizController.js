'use strict';

const { sequelize, LessonQuiz, QuizAttempt, User } = require('../models');
const { lessonAccess } = require('../services/lessonAccess');
const { fail } = require('../services/auth');
const { run, text, sqlId } = require('./documentValidation');
const events = require('../realtime/events');
const {
  questionType,
  questionsFrom,
  questionsForClient,
  gradeAnswers,
  gradeText,
} = require('../services/quizQuestions');

const include = { model: User, as: 'student', attributes: ['id', 'name'] };
const publish = (lessonId, studentUserId) =>
  events.publish('lesson:quizzes-updated', { lessonId, studentUserId });
const serializeAttempt = (row) => ({
  id: row.id,
  student: row.student,
  answers: row.answers,
  score: row.score,
  textMarks: row.textMarks,
  feedback: row.feedback,
  reviewedAt: row.reviewedAt,
  createdAt: row.createdAt,
});

async function quizFor(req, transaction) {
  const quiz = await LessonQuiz.findOne({
    where: { lessonId: req.lessonId, id: sqlId(req.params.quizId) },
    transaction,
  });

  if (!quiz) throw fail('Quiz not found', 404);

  return quiz;
}

async function ensureOpen(req, transaction) {
  const lesson = await lessonAccess(req.user, req.lessonId, true, transaction);

  if (lesson.status === 'cancelled') throw fail('Lesson cancelled', 409);
}

exports.list = run(async (req, res) => {
  const quizzes = await LessonQuiz.findAll({
    where: { lessonId: req.lessonId },
    order: [['id', 'DESC']],
  });
  const attempts = await QuizAttempt.findAll({
    attributes: ['quizId', 'score', 'reviewedAt'],
    where: {
      quizId: quizzes.map((quiz) => quiz.id),
      ...(req.user.role === 'student' && { studentUserId: req.user.id }),
    },
    raw: true,
  });
  const byQuiz = new Map();

  for (const attempt of attempts) {
    const group = byQuiz.get(attempt.quizId) || [];
    group.push(attempt);
    byQuiz.set(attempt.quizId, group);
  }

  res.json(
    quizzes.map((quiz) => {
      const group = byQuiz.get(quiz.id) || [];

      return {
        id: quiz.id,
        title: quiz.title,
        questionCount: quiz.questions.length,
        textCount: quiz.questions.filter((question) => questionType(question) === 'text').length,
        ...(req.user.role === 'tutor'
          ? {
              attemptCount: group.length,
              unreviewedCount: group.filter((item) => !item.reviewedAt).length,
            }
          : { score: group[0]?.score ?? null, reviewed: Boolean(group[0]?.reviewedAt) }),
      };
    })
  );
});

exports.get = run(async (req, res) => {
  const quiz = await quizFor(req);
  const tutor = req.user.role === 'tutor';
  const attempts = await QuizAttempt.findAll({
    where: { quizId: quiz.id, ...(!tutor && { studentUserId: req.user.id }) },
    include,
    order: [['id', 'DESC']],
  });

  res.json({
    id: quiz.id,
    title: quiz.title,
    questions: questionsForClient(quiz.questions, tutor || attempts.length > 0),
    attempts: attempts.map(serializeAttempt),
  });
});

exports.create = run(async (req, res) => {
  const title = text(req.body.title, 150);
  const questions = questionsFrom(req.body.questions);

  const row = await sequelize.transaction(async (transaction) => {
    await ensureOpen(req, transaction);

    return LessonQuiz.create({ lessonId: req.lessonId, title, questions }, { transaction });
  });

  await publish(req.lessonId);
  res.status(201).json({ id: row.id });
});

exports.attempt = run(async (req, res) => {
  const row = await sequelize.transaction(async (transaction) => {
    await ensureOpen(req, transaction);
    const quiz = await quizFor(req, transaction);
    const { answers, score } = gradeAnswers(quiz.questions, req.body.answers);

    const where = { quizId: quiz.id, studentUserId: req.user.id };
    if (await QuizAttempt.findOne({ where, transaction }))
      throw fail('Quiz already submitted', 409);

    return QuizAttempt.create({ ...where, answers, score }, { transaction });
  });

  row.student = { id: req.user.id, name: req.user.name };
  await publish(req.lessonId, req.user.id);
  res.status(201).json(serializeAttempt(row));
});

exports.review = run(async (req, res) => {
  const id = sqlId(req.params.attemptId);
  const value = req.body.feedback;
  const feedback = value === undefined || value === '' ? null : text(value, 5000);
  const row = await sequelize.transaction(async (transaction) => {
    await lessonAccess(req.user, req.lessonId, true, transaction);
    const quiz = await quizFor(req, transaction);
    const row = await QuizAttempt.findOne({ where: { id, quizId: quiz.id }, include, transaction });

    if (!row) throw fail('Quiz attempt not found', 404);
    if (row.reviewedAt) throw fail('Attempt already reviewed', 409);

    const { marks, points } = gradeText(quiz.questions, req.body.textMarks);
    await row.update(
      { feedback, textMarks: marks, score: row.score + points, reviewedAt: new Date() },
      { transaction }
    );

    return row;
  });

  await publish(req.lessonId, row.studentUserId);
  res.json(serializeAttempt(row));
});
