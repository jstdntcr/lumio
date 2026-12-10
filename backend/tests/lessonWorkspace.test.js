'use strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const { io } = require('socket.io-client');
const db = require('../models');
const app = require('../app');
const { attach } = require('../realtime');
const { loginSession } = require('./helpers/session');

test('Lesson board, homework and quizzes persist data and restrict access', async (t) => {
  assert.match(process.env.DATABASE_URL || '', /test|stage01/);
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-workspace-test-'));
  process.env.UPLOAD_DIR = directory;
  const server = createServer(app);
  const realtime = attach(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const users = [];
  const sockets = [];
  let lesson;

  t.after(async () => {
    sockets.forEach((socket) => socket.disconnect());
    await realtime.close();
    if (lesson) await lesson.destroy();
    for (const user of users.reverse()) await user.destroy();
    await fs.rm(directory, { recursive: true, force: true });
    await db.sequelize.close();
  });

  async function account(role, name) {
    const user = await db.User.create({ role, name, email: `${name}-${Date.now()}@example.com` });
    users.push(user);
    return { user, accessToken: (await loginSession(user.id)).accessToken };
  }

  const tutor = await account('tutor', 'tutor');
  const first = await account('student', 'first');
  const second = await account('student', 'second');
  const outsider = await account('student', 'outsider');
  const tutorProfile = await db.Tutor.create({ userId: tutor.user.id, name: 'Tutor' });
  const firstProfile = await db.Student.create({ userId: first.user.id, name: 'First' });
  const secondProfile = await db.Student.create({ userId: second.user.id, name: 'Second' });

  lesson = await db.Lesson.create({
    tutorId: tutorProfile.id,
    topic: 'Workspace',
    scheduledAt: new Date(),
  });
  await lesson.setStudents([firstProfile.id, secondProfile.id]);

  async function request(
    account,
    route,
    { method = 'GET', body, status = 200, binary = false } = {}
  ) {
    const headers = { Authorization: `Bearer ${account.accessToken}` };

    if (body && !(body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(body);
    }

    const response = await fetch(`${base}/api/lessons/${lesson.id}/${route}`, {
      method,
      headers,
      body,
    });
    assert.equal(response.status, status, response.status === status ? '' : await response.text());
    if (binary) return response;
    if (status !== 204) return response.json();
  }

  async function connect(account) {
    const socket = io(base, { auth: { token: account.accessToken }, transports: ['websocket'] });
    sockets.push(socket);
    await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
    assert.equal(
      (await socket.timeout(4000).emitWithAck('lesson:join', { lessonId: lesson.id, media: false }))
        .ok,
      true
    );
    return socket;
  }

  const [tutorSocket, firstSocket, secondSocket] = await Promise.all(
    [tutor, first, second].map(connect)
  );
  const png = await sharp({ create: { width: 24, height: 12, channels: 3, background: '#ffcc66' } })
    .png()
    .toBuffer();

  function photoFile(name) {
    const form = new FormData();
    form.set('file', new Blob([png]), name);
    return form;
  }

  const line = {
    width: 3,
    color: '#24272f',
    points: [
      [0, 0],
      [1, 1],
    ],
  };
  await t.test('both roles share strokes and protected photos', async () => {
    await request(outsider, 'board', { status: 403 });
    const updated = once(tutorSocket, 'lesson:board-updated', {
      signal: AbortSignal.timeout(5000),
    });
    const stroke = await request(first, 'board/strokes', {
      method: 'POST',
      body: line,
      status: 201,
    });
    assert.deepEqual((await updated)[0], { lessonId: lesson.id });
    await request(tutor, 'board/strokes', {
      method: 'POST',
      body: { ...line, points: [[3.1, 0]] },
      status: 400,
    });

    const upload = photoFile('board.png');
    upload.set('x', '1.8');
    upload.set('y', '1');
    const photo = await request(tutor, 'board/photos', {
      method: 'POST',
      body: upload,
      status: 201,
    });
    assert.ok(photo.content.x > 1, 'photo is placed outside the original view');
    assert.deepEqual(
      (await request(second, 'board')).map(({ id }) => id),
      [stroke.id, photo.id]
    );
    const image = await request(first, `board/photos/${photo.id}`, { binary: true });
    assert.equal(image.headers.get('content-type'), 'image/webp');
    assert.equal((await sharp(Buffer.from(await image.arrayBuffer())).metadata()).format, 'webp');
    await request(outsider, `board/photos/${photo.id}`, { status: 403 });
    await request(second, `board/${photo.id}`, { method: 'DELETE', status: 404 });
    await request(first, `board/${stroke.id}`, { method: 'DELETE', status: 204 });
  });

  await t.test('homework is private and can be resubmitted after review', async () => {
    const excluded = [];
    secondSocket.on('lesson:homework-updated', (data) => excluded.push(data));
    const updated = once(tutorSocket, 'lesson:homework-updated', {
      signal: AbortSignal.timeout(5000),
    });
    const work = await request(first, 'homework', {
      method: 'POST',
      body: photoFile('работа.png'),
      status: 201,
    });
    assert.deepEqual((await updated)[0], { lessonId: lesson.id });
    assert.deepEqual(excluded, []);
    assert.equal(work.fileName, 'работа.png');
    assert.equal(work.reviewStatus, null);
    assert.deepEqual(await request(second, 'homework'), []);
    await request(second, `homework/${work.id}/download`, { status: 404 });
    await request(first, `homework/${work.id}`, {
      method: 'PATCH',
      body: { status: 'accepted' },
      status: 403,
    });
    const download = await request(tutor, `homework/${work.id}/download`, { binary: true });
    assert.match(download.headers.get('content-disposition'), /^attachment/);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), png);

    const change = once(firstSocket, 'lesson:homework-updated', {
      signal: AbortSignal.timeout(5000),
    });
    await request(tutor, `homework/${work.id}`, {
      method: 'PATCH',
      body: { status: 'revision', feedback: 'Поясните второй шаг.' },
    });
    await change;
    assert.equal((await request(first, 'homework'))[0].feedback, 'Поясните второй шаг.');
    await request(first, 'homework', {
      method: 'POST',
      body: photoFile('исправлено.png'),
      status: 201,
    });
    assert.deepEqual(
      (await request(tutor, 'homework')).map((item) => item.reviewStatus),
      [null, 'revision']
    );
  });

  await t.test(
    'quiz grading hides keys until submission and results from other students',
    async () => {
      const body = {
        title: 'Math',
        questions: [{ prompt: '2 + 2', options: ['3', '4'], correct: 1 }],
      };
      await request(first, 'quizzes', { method: 'POST', body, status: 403 });
      const { id } = await request(tutor, 'quizzes', { method: 'POST', body, status: 201 });
      const route = `quizzes/${id}`;
      const before = await request(first, route);
      assert.equal('correct' in before.questions[0], false);
      assert.deepEqual(before.attempts, []);
      await request(outsider, route, { status: 403 });
      await request(first, route + '/attempts', {
        method: 'POST',
        body: { answers: [] },
        status: 400,
      });
      const attempt = await request(first, route + '/attempts', {
        method: 'POST',
        body: { answers: [1] },
        status: 201,
      });
      assert.equal(attempt.score, 1);
      await request(first, route + '/attempts', {
        method: 'POST',
        body: { answers: [0] },
        status: 409,
      });

      const secondView = await request(second, route);
      assert.deepEqual(secondView.attempts, []);
      assert.equal('correct' in secondView.questions[0], false);
      const target = `${route}/attempts/${attempt.id}`;
      await request(second, target, { method: 'PATCH', body: { feedback: 'No' }, status: 403 });
      const result = await request(tutor, route);
      assert.equal(result.attempts[0].student.id, first.user.id);
      assert.deepEqual(result.attempts[0].answers, [1]);
      await request(tutor, target, { method: 'PATCH', body: { feedback: 'Отлично!' } });
      const studentResult = await request(first, route);
      assert.equal(studentResult.questions[0].correct, 1);
      assert.equal(studentResult.attempts[0].feedback, 'Отлично!');
    }
  );

  await t.test(
    'multiple-choice questions require an exact set and written answers are graded privately',
    async () => {
      const body = {
        title: 'Mixed answers',
        questions: [
          {
            type: 'multiple',
            prompt: 'Select even numbers',
            options: ['2', '3', '4'],
            correct: [2, 0],
          },
          { type: 'text', prompt: 'Explain your answer' },
          { type: 'text', prompt: 'Provide another example' },
        ],
      };
      const { id } = await request(tutor, 'quizzes', { method: 'POST', body, status: 201 });
      const route = `quizzes/${id}`;
      const before = await request(first, route);
      assert.deepEqual(before.questions, [
        { type: 'multiple', prompt: 'Select even numbers', options: ['2', '3', '4'] },
        { type: 'text', prompt: 'Explain your answer' },
        { type: 'text', prompt: 'Provide another example' },
      ]);
      await request(first, route + '/attempts', {
        method: 'POST',
        status: 400,
        body: { answers: [[0, 0], 'Because…', '6'] },
      });
      await request(first, route + '/attempts', {
        method: 'POST',
        status: 400,
        body: { answers: [[0, 2], ' ', '6'] },
      });
      const attempt = await request(first, route + '/attempts', {
        method: 'POST',
        status: 201,
        body: { answers: [[2, 0], ' They divide by two. ', '6'] },
      });
      assert.equal(attempt.score, 1);
      assert.deepEqual(attempt.answers, [[0, 2], 'They divide by two.', '6']);
      assert.equal(attempt.textMarks, null);
      const incorrect = await request(second, route + '/attempts', {
        method: 'POST',
        status: 201,
        body: { answers: [[0, 1, 2], 'Because…', '9'] },
      });
      assert.equal(incorrect.score, 0);

      const target = `${route}/attempts/${attempt.id}`;
      await request(tutor, target, {
        method: 'PATCH',
        status: 400,
        body: { textMarks: { 1: true } },
      });
      await request(tutor, target, {
        method: 'PATCH',
        status: 400,
        body: { textMarks: { 0: true, 1: true, 2: false } },
      });
      const reviewed = await request(tutor, target, {
        method: 'PATCH',
        body: { textMarks: { 1: true, 2: false }, feedback: 'Check the example' },
      });
      assert.equal(reviewed.score, 2);
      assert.deepEqual(reviewed.textMarks, { 1: true, 2: false });
      await request(tutor, target, {
        method: 'PATCH',
        status: 409,
        body: { textMarks: { 1: true, 2: true } },
      });
      const firstView = await request(first, route);
      assert.equal(firstView.attempts.length, 1);
      assert.equal(firstView.attempts[0].score, 2);
      assert.equal(firstView.attempts[0].feedback, 'Check the example');
      const secondView = await request(second, route);
      assert.equal(secondView.attempts.length, 1);
      assert.equal(secondView.attempts[0].textMarks, null);
    }
  );

  await t.test('stored quizzes without a type still load and grade as single choice', async () => {
    const quiz = await db.LessonQuiz.create({
      lessonId: lesson.id,
      title: 'Legacy',
      questions: [{ prompt: 'Choose B', options: ['A', 'B'], correct: 1 }],
    });
    const route = `quizzes/${quiz.id}`;
    const before = await request(first, route);
    assert.equal(before.questions[0].type, 'single');
    assert.equal('correct' in before.questions[0], false);
    const attempt = await request(first, route + '/attempts', {
      method: 'POST',
      body: { answers: [1] },
      status: 201,
    });
    assert.equal(attempt.score, 1);
    const reviewed = await request(tutor, `${route}/attempts/${attempt.id}`, {
      method: 'PATCH',
      body: {},
    });
    assert.equal(reviewed.score, 1);
  });

  await lesson.update({ status: 'done' });
  await request(first, 'board/strokes', { method: 'POST', body: line, status: 409 });
  assert.equal((await request(tutor, 'board')).length, 1);
});
