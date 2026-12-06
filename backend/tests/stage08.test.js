'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'stage08-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'stage08-refresh-secret-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const mongo = require('../config/mongo');
const { Review } = require('../mongo');
const auth = require('../services/auth');
const app = require('../app');

test('Stage 8: catalog filters, safe booking, review eligibility and sorted cursor pagination', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage08/);
  assert.match(process.env.MONGO_URI || '', /test|stage08/);
  await mongo.connect();

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const users = [];
  const tutors = [];
  const subjects = [];
  const students = [];
  const prefix = `stage08-${Date.now()}`;

  async function person(role, name) {
    const user = await db.User.create({
      email: `${prefix}-${name}@example.com`,
      name,
      role,
    });

    users.push(user.id);

    return {
      user,
      token: (await require('./helpers/session').loginSession(user.id)).accessToken,
    };
  }

  async function call(path, token, method = 'GET', body, status = 200) {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    const data = response.status === 204 ? null : await response.json();

    assert.equal(response.status, status, JSON.stringify(data));

    return data;
  }

  try {
    const a = await person('student', 'student-a');
    const b = await person('student', 'student-b');
    const c = await person('student', 'student-c');
    const teacher = await person('tutor', 'teacher');
    const other = await person('tutor', 'other');
    const parent = await person('parent', 'parent');
    const admin = await person('admin', 'admin');

    for (const account of [a, b, c]) {
      const row = await db.Student.create({
        userId: account.user.id,
        name: account.user.name,
      });

      students.push(row.id);
      account.studentId = row.id;
    }

    const alpha = await db.Subject.create({ name: `${prefix}-alpha` });
    const beta = await db.Subject.create({ name: `${prefix}-beta` });

    subjects.push(alpha.id, beta.id);

    const first = await db.Tutor.create({
      userId: teacher.user.id,
      name: `${prefix}-first`,
      city: prefix,
      hourlyRate: 30,
      experienceYears: 3,
    });
    const second = await db.Tutor.create({
      userId: other.user.id,
      name: `${prefix}-second`,
      city: prefix,
      hourlyRate: 70,
      experienceYears: 9,
    });

    tutors.push(first.id, second.id);
    await first.setSubjects([alpha.id, beta.id]);
    await second.setSubjects([beta.id]);

    const options = await call('/api/tutors/options');

    assert(options.cities.includes(prefix));
    assert(options.maxHourlyRate >= 70);

    const filter = `/api/tutors?city=${prefix}&subjectIds=${alpha.id},${beta.id}`;

    assert.equal((await call(filter + '&minPrice=20&maxPrice=35')).items[0].id, first.id);
    assert.equal(
      (await call(filter + '&sort=experienceYears&order=DESC&limit=1')).items[0].id,
      second.id
    );
    assert.equal(
      (await call(filter + '&sort=hourlyRate&order=ASC&offset=1')).items[0].id,
      second.id
    );
    assert.equal((await call(filter + '&minRating=4.5')).total, 0);

    for (const query of [
      'minPrice=-1',
      'maxPrice=Infinity',
      'minPrice=9&maxPrice=1',
      'subjectIds=1,x',
      'subjectId=1&subjectIds=2',
      'sort=unknown',
      'order=unknown',
    ])
      await call('/api/tutors?' + query, null, 'GET', undefined, 400);

    await call(`/api/tutors/${first.id}/interaction`, null, 'GET', undefined, 401);
    assert.deepEqual(await call(`/api/tutors/${first.id}/interaction`, a.token), {
      studentId: a.studentId,
      canReview: false,
      isOwnTutor: false,
    });
    assert.equal(
      (await call(`/api/tutors/${first.id}/interaction`, teacher.token)).isOwnTutor,
      true
    );

    const draft = {
      tutorId: first.id,
      studentId: a.studentId,
      subjectId: alpha.id,
      requestedAt: new Date(Date.now() + 86400000).toISOString(),
      message: 'Study together',
    };

    await call('/api/bookings', parent.token, 'POST', draft, 403);
    await call('/api/bookings', teacher.token, 'POST', draft, 403);
    await call('/api/bookings', a.token, 'POST', { ...draft, studentId: b.studentId }, 403);
    await call('/api/bookings', a.token, 'POST', { ...draft, subjectId: 1 }, 400);
    await call(
      '/api/bookings',
      a.token,
      'POST',
      { ...draft, requestedAt: '2020-01-01T12:00:00Z' },
      400
    );
    await call('/api/bookings', a.token, 'POST', { ...draft, message: 'x'.repeat(2001) }, 400);

    const booking = await call('/api/bookings', a.token, 'POST', draft, 201);

    assert.equal(booking.status, 'pending');
    assert.equal(await db.Lesson.count({ where: { tutorId: first.id } }), 0);

    const accepted = await call(`/api/bookings/${booking.id}/status`, teacher.token, 'PATCH', {
      status: 'accepted',
      topic: 'Group lesson',
    });
    const reviewsPath = `/api/tutors/${first.id}/reviews`;

    await call(reviewsPath, a.token, 'POST', { rating: 5, comment: 'Too early' }, 403);
    await call(`/api/lessons/${accepted.lessonId}`, teacher.token, 'PUT', {
      studentIds: students,
    });
    await call(`/api/lessons/${accepted.lessonId}/status`, teacher.token, 'PATCH', {
      status: 'done',
    });
    assert.equal((await call(`/api/tutors/${first.id}/interaction`, a.token)).canReview, true);

    const one = await call(reviewsPath, a.token, 'POST', { rating: 5, comment: 'First' }, 201);
    const two = await call(reviewsPath, b.token, 'POST', { rating: 3, comment: 'Second' }, 201);
    const three = await call(reviewsPath, c.token, 'POST', { rating: 5, comment: 'Third' }, 201);

    await call(reviewsPath, a.token, 'POST', { rating: 5, comment: 'Duplicate' }, 409);
    await call(reviewsPath, parent.token, 'POST', { rating: 5, comment: 'Parent' }, 403);
    assert.equal((await call(reviewsPath + '/mine', a.token))._id, one._id);
    await call(reviewsPath + '/mine', null, 'GET', undefined, 401);
    await call(reviewsPath + '/mine', parent.token, 'GET', undefined, 403);

    for (const [sort, ratings] of [
      ['highest', [5, 5, 3]],
      ['lowest', [3, 5, 5]],
      ['oldest', [5, 3, 5]],
      ['newest', [5, 3, 5]],
    ]) {
      let cursor;
      let items = [];

      do {
        const page = await call(
          reviewsPath + `?limit=1&sort=${sort}` + (cursor ? `&before=${cursor}` : '')
        );

        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);

      assert.deepEqual(
        items.map((item) => item.rating),
        ratings
      );
      assert.equal(new Set(items.map((item) => item._id)).size, 3);
    }

    const liked = await call(`/api/reviews/${one._id}/like`, parent.token, 'PUT');

    assert.equal(liked.likes.length, 1);
    assert.equal((await call(`/api/reviews/${one._id}/like`, parent.token, 'PUT')).likes.length, 1);
    await call(`/api/reviews/${one._id}/replies`, other.token, 'POST', { text: 'Not mine' }, 403);

    const replied = await call(
      `/api/reviews/${one._id}/replies`,
      teacher.token,
      'POST',
      { text: 'Thank you' },
      201
    );

    await call(
      `/api/reviews/${one._id}/replies/${replied.replies[0]._id}`,
      a.token,
      'DELETE',
      undefined,
      403
    );
    await call(
      `/api/reviews/${one._id}/replies/${replied.replies[0]._id}`,
      admin.token,
      'DELETE',
      undefined,
      204
    );
    await call(`/api/reviews/${one._id}`, b.token, 'PATCH', { rating: 1 }, 403);
    await call(`/api/reviews/${one._id}`, a.token, 'PATCH', {
      rating: 4,
      comment: 'Updated',
    });
    assert.equal((await call(`/api/tutors/${first.id}`)).rating, 4);
    await call(`/api/reviews/${two._id}`, b.token, 'DELETE', undefined, 204);
    await call(reviewsPath + `?sort=highest&before=${two._id}`, null, 'GET', undefined, 400);
    await first.update({ isActive: false });
    await call('/api/bookings', a.token, 'POST', draft, 400);
    await call(`/api/tutors/${first.id}`, null, 'GET', undefined, 404);
  } finally {
    await Review.deleteMany({ tutorId: tutors });
    await db.Booking.destroy({ where: { tutorId: tutors } });
    await db.Lesson.destroy({ where: { tutorId: tutors } });
    await db.Tutor.destroy({ where: { id: tutors } });
    await db.Student.destroy({ where: { id: students } });
    await db.User.destroy({ where: { id: users } });
    await db.Subject.destroy({ where: { id: subjects } });
    await new Promise((resolve) => server.close(resolve));
    await Promise.all([db.sequelize.close(), mongo.close()]);
  }
});
