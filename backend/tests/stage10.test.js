'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'stage10-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'stage10-refresh-secret-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../models');
const app = require('../app');
const auth = require('./helpers/session');

test('Stage 10: scoped dashboards, group counts, child selection, booking workflow and atomic profile updates', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage/);

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const prefix = `stage10-${Date.now()}`;
  const users = [];
  const lessons = [];
  const bookings = [];

  async function account(role, name) {
    const user = await db.User.create({
      role,
      name,
      email: `${prefix}-${name}@example.com`,
    });

    users.push(user.id);

    const token = (await auth.loginSession(user.id)).accessToken;

    return { user, token };
  }

  async function call(path, token, method = 'GET', body, status = 200) {
    const response = await fetch(base + '/api' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    const data = response.status === 204 ? null : await response.json();

    assert.equal(response.status, status, `${path}: ${JSON.stringify(data)}`);

    return data;
  }

  let subject;

  try {
    subject = await db.Subject.create({ name: prefix });

    const teacher = await account('tutor', 'teacher');
    const other = await account('tutor', 'other');
    const parent = await account('parent', 'parent');
    const lonely = await account('parent', 'lonely');
    const tutor = await db.Tutor.create({
      userId: teacher.user.id,
      name: 'Teacher',
    });
    const otherTutor = await db.Tutor.create({
      userId: other.user.id,
      name: 'Other',
    });

    await tutor.setSubjects([subject.id]);

    const studentAccounts = await Promise.all(
      ['one', 'two', 'outsider'].map((name) => account('student', name))
    );
    const students = await Promise.all(
      studentAccounts.map((item) =>
        db.Student.create({ userId: item.user.id, name: item.user.name })
      )
    );

    await students[0].addParent(parent.user.id);
    await students[1].addParent(parent.user.id);

    const now = new Date();
    const monthFrom = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthTo = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const weekFrom = new Date(now);

    weekFrom.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    weekFrom.setHours(0, 0, 0, 0);

    const weekTo = new Date(weekFrom);

    weekTo.setDate(weekTo.getDate() + 7);

    const params = new URLSearchParams({
      weekFrom: weekFrom.toISOString(),
      weekTo: weekTo.toISOString(),
      monthFrom: monthFrom.toISOString(),
      monthTo: monthTo.toISOString(),
    });

    async function lesson(tutorId, ids, status, scheduledAt) {
      const row = await db.Lesson.create({
        tutorId,
        subjectId: subject.id,
        topic: prefix,
        scheduledAt,
        status,
        durationMinutes: 60,
      });

      lessons.push(row.id);
      await row.setStudents(ids);

      return row;
    }

    await lesson(
      tutor.id,
      [students[0].id, students[1].id],
      'done',
      new Date(+monthFrom + 3600000)
    );

    const future = await lesson(
      tutor.id,
      [students[0].id],
      'planned',
      new Date(Date.now() + 3600000)
    );

    await lesson(otherTutor.id, [students[2].id], 'done', new Date(+monthFrom + 7200000));

    const pending = await db.Booking.create({
      tutorId: tutor.id,
      studentId: students[2].id,
      subjectId: subject.id,
      message: 'Learn',
      requestedAt: new Date(Date.now() + 3600000),
    });

    bookings.push(pending.id);

    const dash = (token, extra = '') => call(`/dashboard?${params}${extra}`, token);

    await call(`/dashboard?${params}`, undefined, 'GET', undefined, 401);

    const parentDash = await dash(parent.token);

    assert.equal(parentDash.stats.completedMonth, 1, 'A group shared by two children counts once');
    assert.equal(parentDash.children.length, 2);
    assert(parentDash.children.every((child) => child.completedMonth === 1));
    assert.equal(parentDash.tutors.length, 1);
    assert.equal(parentDash.tutors[0].id, tutor.id);
    assert.equal(parentDash.upcoming[0].id, future.id);
    assert(!parentDash.bookings.some((row) => row.id === pending.id));
    assert.equal((await dash(parent.token, `&studentId=${students[1].id}`)).upcoming.length, 0);
    await call(
      `/dashboard?${params}&studentId=${students[2].id}`,
      parent.token,
      'GET',
      undefined,
      403
    );
    await call(
      `/dashboard?${params}&studentId=${students[0].id}`,
      studentAccounts[0].token,
      'GET',
      undefined,
      403
    );

    const empty = await dash(lonely.token);

    assert.equal(empty.children.length, 0);
    assert.equal(empty.stats.completedMonth, 0);
    assert.equal(empty.week.total, 0);

    const own = await dash(teacher.token);

    assert.equal(own.stats.students, 2);
    assert.equal(own.students.length, 3, 'Pending applicants can be selected for a first lesson');
    assert.equal(own.stats.pendingBookings, 1);
    assert.equal(own.bookings[0].id, pending.id);
    assert.equal(own.stats.rating, null);
    assert.equal(own.tutor.id, tutor.id);
    await call('/dashboard?weekFrom=bad', teacher.token, 'GET', undefined, 400);

    const accepted = await call(`/bookings/${pending.id}/status`, teacher.token, 'PATCH', {
      status: 'accepted',
      lessonId: future.id,
    });

    assert.equal(accepted.lessonId, future.id);
    assert(await future.hasStudent(students[2].id));
    assert.equal((await dash(teacher.token)).stats.pendingBookings, 0);
    await call(`/lessons/${future.id}/status`, parent.token, 'PATCH', { status: 'cancelled' }, 403);
    await call(`/lessons/${future.id}/status`, other.token, 'PATCH', { status: 'cancelled' }, 403);

    const created = await call(
      '/lessons',
      teacher.token,
      'POST',
      {
        tutorId: tutor.id,
        studentIds: students.slice(0, 2).map((s) => s.id),
        topic: 'New group',
        subjectId: subject.id,
        scheduledAt: new Date(Date.now() + 7200000).toISOString(),
        durationMinutes: 45,
      },
      201
    );

    lessons.push(created.id);
    assert.equal(created.students.length, 2);

    const sorted = await call('/lessons?order=DESC', teacher.token);

    assert(
      sorted.items.every(
        (row, index) =>
          !index || new Date(row.scheduledAt) <= new Date(sorted.items[index - 1].scheduledAt)
      )
    );

    const profile = await call('/profile', teacher.token);

    assert.equal(profile.tutor.id, tutor.id);
    assert.equal(profile.student, null);
    assert.equal(profile.user.mfaSecret, undefined);
    await call('/profile', teacher.token, 'PATCH', {
      name: 'Renamed',
      avatarUrl: 'https://example.com/photo.jpg',
      profile: {
        city: 'Гродно',
        bio: 'About',
        hourlyRate: 40,
        experienceYears: 5,
        subjectIds: [subject.id],
      },
      role: 'admin',
    });
    await tutor.reload();
    await teacher.user.reload();
    assert.equal(tutor.name, 'Renamed');
    assert.equal(teacher.user.name, 'Renamed');
    assert.equal(tutor.photoUrl, 'https://example.com/photo.jpg');
    assert.equal(teacher.user.role, 'tutor');
    await call(
      '/profile',
      teacher.token,
      'PATCH',
      { name: 'Must rollback', profile: { subjectIds: [2147483647] } },
      400
    );
    await teacher.user.reload();
    assert.equal(teacher.user.name, 'Renamed');
    await call('/profile', teacher.token, 'PATCH', { avatarUrl: 'javascript:alert(1)' }, 400);
    await call('/profile', studentAccounts[0].token, 'PATCH', {
      name: 'Student renamed',
      profile: {
        grade: 11,
        goal: 'Exams',
        phone: '+375291234567',
        parentIds: [lonely.user.id],
      },
    });
    await students[0].reload();
    assert.equal(students[0].name, 'Student renamed');
    assert.equal(students[0].grade, 11);
    assert.equal(students[0].goal, 'Exams');
    assert(!(await students[0].hasParent(lonely.user.id)));
    await call('/profile', studentAccounts[0].token, 'PATCH', { profile: { grade: 12 } }, 400);
    await call('/profile', parent.token, 'PATCH', { profile: { grade: 9 } }, 400);
    await call('/profile', parent.token, 'PATCH', { profile: null }, 400);
    assert.equal((await call('/lessons?status=done', studentAccounts[0].token)).total, 1);
  } finally {
    await db.Booking.destroy({ where: { id: bookings } });
    await db.Lesson.destroy({ where: { id: lessons } });
    await db.User.destroy({ where: { id: users } });

    if (subject) await subject.destroy();

    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
  }
});
