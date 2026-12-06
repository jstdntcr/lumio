'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const mongo = require('../config/mongo');
const { Review, ChatMessage } = require('../mongo');
const { loginSession } = require('./helpers/session');
const app = require('../app');

test('MongoDB reviews, group chat persistence and per-user read receipts', async () => {
  assert.match(process.env.DATABASE_URL || '', /stage01|test/);
  assert.match(
    process.env.MONGO_URI || '',
    /stage03|test/,
    'Set MONGO_URI to a disposable database'
  );
  await mongo.connect();

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const users = [];
  const lessonIds = [];
  let tutor;

  async function call(path, { method = 'GET', token, body } = {}, status = 200) {
    const res = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    const data = res.status === 204 ? null : await res.json();

    assert.equal(res.status, status, JSON.stringify(data));

    return data;
  }

  async function account(role, name) {
    const user = await db.User.create({
      email: `docs-${name}-${Date.now()}@example.com`,
      role,
      name,
    });

    users.push(user);

    return { user, token: (await loginSession(user.id)).accessToken };
  }

  try {
    const teacher = await account('tutor', 'teacher');
    const a = await account('student', 'a');
    const b = await account('student', 'b');
    const outsider = await account('student', 'outsider');
    const parent = await account('parent', 'parent');
    const admin = await account('admin', 'admin');

    tutor = await db.Tutor.create({
      userId: teacher.user.id,
      name: 'Document Tutor',
    });

    const studentA = await db.Student.create({
      userId: a.user.id,
      name: 'Student A',
    });
    const studentB = await db.Student.create({
      userId: b.user.id,
      name: 'Student B',
    });

    await db.Student.create({ userId: outsider.user.id, name: 'Outsider' });
    await studentA.setParents([parent.user.id]);

    const lesson = await db.Lesson.create({
      tutorId: tutor.id,
      topic: 'Group',
      scheduledAt: new Date(),
      status: 'planned',
    });

    lessonIds.push(lesson.id);
    await lesson.setStudents([studentA.id, studentB.id]);
    await call('/ready');

    const reviewsPath = `/api/tutors/${tutor.id}/reviews`;
    const messagesPath = `/api/lessons/${lesson.id}/messages`;

    await call(reviewsPath, { method: 'POST', body: { rating: 5, comment: 'Great' } }, 401);
    await call(
      reviewsPath,
      {
        method: 'POST',
        token: teacher.token,
        body: { rating: 5, comment: 'Self' },
      },
      403
    );
    await call(
      reviewsPath,
      {
        method: 'POST',
        token: outsider.token,
        body: { rating: 5, comment: 'Fake' },
      },
      403
    );
    await call(
      reviewsPath,
      {
        method: 'POST',
        token: a.token,
        body: { rating: 5, comment: 'Too early' },
      },
      403
    );
    await lesson.update({ status: 'done' });

    for (const body of [
      { rating: 6, comment: 'Invalid' },
      { rating: 4.5, comment: 'Invalid' },
      { rating: '5', comment: 'Invalid' },
      { rating: 5, comment: ' ' },
    ])
      await call(reviewsPath, { method: 'POST', token: a.token, body }, 400);

    const first = await call(
      reviewsPath,
      {
        method: 'POST',
        token: a.token,
        body: {
          rating: 5,
          comment: 'Great',
          studentId: studentB.id,
          authorId: outsider.user.id,
        },
      },
      201
    );

    assert.equal(first.authorId, a.user.id);
    assert.equal(first.studentId, studentA.id);

    const duplicate = await Promise.all(
      [1, 2].map(() =>
        fetch(base + reviewsPath, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${b.token}`,
          },
          body: JSON.stringify({ rating: 3, comment: 'Good' }),
        })
      )
    );

    assert.deepEqual(duplicate.map((r) => r.status).sort(), [201, 409]);

    const second = await duplicate.find((r) => r.status === 201).json();
    const publicPage = await call(reviewsPath + '?limit=1');

    assert.equal(publicPage.rating, 4);
    assert.equal(publicPage.reviewCount, 2);
    assert.equal(publicPage.items.length, 1);
    assert(publicPage.nextCursor);

    const next = await call(reviewsPath + `?limit=1&before=${publicPage.nextCursor}`);

    assert.equal(next.items.length, 1);
    assert.notEqual(next.items[0]._id, publicPage.items[0]._id);
    await tutor.reload();
    assert.equal(tutor.rating, 4);
    assert.equal(tutor.reviewCount, 2);
    await call(
      `/api/reviews/${first._id}`,
      { method: 'PATCH', token: b.token, body: { rating: 1 } },
      403
    );
    await call(`/api/reviews/${first._id}`, {
      method: 'PATCH',
      token: a.token,
      body: { rating: 1, authorId: b.user.id },
    });
    await tutor.reload();
    assert.equal(tutor.rating, 2);

    const liked = await Promise.all(
      [1, 2].map(() =>
        call(`/api/reviews/${first._id}/like`, {
          method: 'PUT',
          token: parent.token,
        })
      )
    );

    assert.equal(liked[1].likes.length, 1);
    await call(`/api/reviews/${first._id}/like`, {
      method: 'DELETE',
      token: parent.token,
    });
    await call(
      `/api/reviews/${first._id}/replies`,
      { method: 'POST', token: a.token, body: { text: 'Fake teacher' } },
      403
    );

    const replied = await call(
      `/api/reviews/${first._id}/replies`,
      { method: 'POST', token: teacher.token, body: { text: 'Thank you' } },
      201
    );

    assert.equal(replied.replies[0].authorId, teacher.user.id);
    await call(
      `/api/reviews/${first._id}/replies/${replied.replies[0]._id}`,
      { method: 'DELETE', token: admin.token },
      204
    );
    await call('/api/reviews/not-an-id', { method: 'DELETE', token: admin.token }, 400);
    await call(reviewsPath + '?before=wrong', {}, 400);
    await call(messagesPath, {}, 401);
    await call(messagesPath, { token: outsider.token }, 403);
    await call(
      messagesPath,
      {
        method: 'POST',
        token: parent.token,
        body: { text: 'No parent posting' },
      },
      403
    );
    await call(
      messagesPath,
      {
        method: 'POST',
        token: admin.token,
        body: { text: 'No impersonation' },
      },
      403
    );
    await call(messagesPath, { method: 'POST', token: a.token, body: { text: ' ' } }, 400);

    const m1 = await call(
      messagesPath,
      {
        method: 'POST',
        token: a.token,
        body: {
          text: 'Hello',
          senderId: teacher.user.id,
          senderRole: 'tutor',
          lessonId: 1,
        },
      },
      201
    );
    const m2 = await call(
      messagesPath,
      { method: 'POST', token: teacher.token, body: { text: 'Welcome' } },
      201
    );
    const m3 = await call(
      messagesPath,
      { method: 'POST', token: b.token, body: { text: 'Hi' } },
      201
    );

    assert.equal(m1.senderId, a.user.id);
    assert.equal(m1.senderRole, 'student');
    assert.equal(m1.lessonId, lesson.id);

    const history = await call(messagesPath + '?limit=2', { token: b.token });

    assert.deepEqual(
      history.items.map((m) => m.text),
      ['Welcome', 'Hi']
    );
    assert(history.nextCursor);

    const older = await call(messagesPath + `?limit=2&before=${history.nextCursor}`, {
      token: parent.token,
    });

    assert.deepEqual(
      older.items.map((m) => m.text),
      ['Hello']
    );
    await Promise.all(
      [1, 2].map(() =>
        call(`${messagesPath}/${m1._id}/read`, {
          method: 'PUT',
          token: b.token,
        })
      )
    );

    const read = await call(`${messagesPath}/${m1._id}/read`, {
      method: 'PUT',
      token: teacher.token,
    });

    assert.equal(read.readBy.length, 3);
    assert.equal(read.readBy.filter((r) => r.userId === b.user.id).length, 1);

    const other = await db.Lesson.create({
      tutorId: tutor.id,
      topic: 'Other',
      scheduledAt: new Date(),
    });

    lessonIds.push(other.id);
    await other.setStudents([studentA.id]);
    await call(
      `/api/lessons/${other.id}/messages/${m1._id}/read`,
      { method: 'PUT', token: a.token },
      404
    );
    await call(`${messagesPath}/${m3._id}`, { method: 'DELETE', token: b.token }, 403);
    await call(`${messagesPath}/${m3._id}`, { method: 'DELETE', token: admin.token }, 204);
    // Actual disconnect/reconnect proves persistence and prompt unavailable responses.
    await mongo.close();
    await call('/ready', {}, 503);
    await call(messagesPath, { token: a.token }, 503);
    await mongo.connect();
    assert.equal((await call(messagesPath, { token: a.token })).items.length, 2);
    await tutor.update({ rating: 4.99, reviewCount: 99 });
    await require('../services/reviews').syncAll();
    await tutor.reload();
    assert.equal(tutor.rating, 2);
    assert.equal(tutor.reviewCount, 2);
    await call(`/api/reviews/${second._id}`, { method: 'DELETE', token: admin.token }, 204);
    await call(`/api/reviews/${first._id}`, { method: 'DELETE', token: a.token }, 204);
    await tutor.reload();
    assert.equal(tutor.rating, 0);
    assert.equal(tutor.reviewCount, 0);
    await lesson.removeStudent(studentB.id);
    await call(messagesPath, { token: b.token }, 403);
  } finally {
    if (mongo.connection.readyState !== 1) await mongo.connect();

    if (tutor) await Review.deleteMany({ tutorId: tutor.id });

    await ChatMessage.deleteMany({ lessonId: { $in: lessonIds } });
    await db.User.destroy({ where: { id: users.map((u) => u.id) } });
    await new Promise((resolve) => server.close(resolve));
    await mongo.close();
    await db.sequelize.close();
  }
});
