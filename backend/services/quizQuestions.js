'use strict';

const { fail } = require('./auth');
const { text } = require('../controllers/documentValidation');

const questionType = (question) => question.type ?? 'single';
const validIndex = (index, options) =>
  Number.isInteger(index) && index >= 0 && index < options.length;

function selection(value, options, message) {
  if (
    !Array.isArray(value) ||
    !value.length ||
    value.length > options.length ||
    new Set(value).size !== value.length ||
    !value.every((index) => validIndex(index, options))
  )
    throw fail(message, 400);

  return [...value].sort((a, b) => a - b);
}

function questionsFrom(value) {
  if (!Array.isArray(value) || !value.length || value.length > 20)
    throw fail('Use 1–20 questions', 400);

  return value.map((question) => {
    const { prompt, options, correct } = question || {};
    const type = questionType(question || {});
    const label = text(prompt, 500);

    if (type === 'text') return { type, prompt: label };

    if (
      !['single', 'multiple'].includes(type) ||
      !Array.isArray(options) ||
      options.length < 2 ||
      options.length > 6
    )
      throw fail('Invalid question type or options', 400);

    const choices = options.map((option) => text(option, 250));
    if (new Set(choices.map((option) => option.toLowerCase())).size !== choices.length)
      throw fail('Answer options must be distinct', 400);

    if (type === 'multiple')
      return {
        type,
        prompt: label,
        options: choices,
        correct: selection(correct, choices, 'Invalid answer key'),
      };

    if (!validIndex(correct, choices)) throw fail('Invalid answer key', 400);

    return { type, prompt: label, options: choices, correct };
  });
}

function questionsForClient(questions, includeKey) {
  return questions.map((question) => {
    const { prompt, options, correct } = question;
    const type = questionType(question);

    if (type === 'text') return { type, prompt };

    return { type, prompt, options, ...(includeKey && { correct }) };
  });
}

function gradeAnswers(questions, value) {
  if (!Array.isArray(value) || value.length !== questions.length)
    throw fail('Answer all questions', 400);

  let score = 0;
  const answers = questions.map((question, index) => {
    const answer = value[index];
    const type = questionType(question);
    if (type === 'text') return text(answer, 750);

    if (type === 'multiple') {
      const chosen = selection(answer, question.options, 'Invalid answer selection');
      if (
        chosen.length === question.correct.length &&
        chosen.every((choice, i) => choice === question.correct[i])
      )
        score++;

      return chosen;
    }

    if (!validIndex(answer, question.options)) throw fail('Invalid answer selection', 400);
    if (answer === question.correct) score++;

    return answer;
  });

  return { answers, score };
}

function gradeText(questions, value = {}) {
  const indices = questions.flatMap((question, index) =>
    questionType(question) === 'text' ? [index] : []
  );

  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).length !== indices.length ||
    indices.some((index) => !Object.hasOwn(value, index) || typeof value[index] !== 'boolean')
  )
    throw fail('Grade every text answer', 400);

  return {
    marks: indices.length ? value : null,
    points: indices.filter((index) => value[index]).length,
  };
}

module.exports = { questionType, questionsFrom, questionsForClient, gradeAnswers, gradeText };
