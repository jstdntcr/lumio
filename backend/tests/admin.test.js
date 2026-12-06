'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'admin-stage12-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'admin-stage12-refresh-secret-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const db = require('../models');
const mongo = require('../config/mongo');
const app = require('../app');
const { attach } = require('../realtime');
const { io } = require('socket.io-client');

test(
  'Admin: MFA/ACL, safe user management, revocation, protected subjects, group pagination and real statistics',
  { timeout: 90000 },
  async () => {
    assert.match(process.env.DATABASE_URL || '', /test|stage/);
    await mongo.connect();

    const server = createServer(app);
    const realtime = attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    const base = `http://127.0.0.1:${server.address().port}/api`;
    const users = [];
    const lessons = [];
    const subjects = [];
    const sockets = [];
    const tag = `admin12-${Date.now()}`;

    async function account(role, suffix) {
      const user = await db.User.create({
        role,
        name: `${tag}-${suffix}`,
        email: `${tag}-${suffix}@example.com`,
      });

      users.push(user.id);

      return {
        user,
        session: await require('./helpers/session').loginSession(user.id),
      };
    }

    async function call(path, account, method = 'GET', body, status = 200) {
      const response = await fetch(base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(account ? { Authorization: `Bearer ${account.session.accessToken}` } : {}),
        },
        body: method === 'GET' ? undefined : JSON.stringify(body || {}),
      });
      const data = response.status === 204 ? null : await response.json();

      assert.equal(response.status, status, JSON.stringify(data));

      return data;
    }

    async function socketFor(account) {
      const socket = io(base.slice(0, -4), {
        auth: { token: account.session.accessToken },
        transports: ['websocket'],
        reconnection: false,
      });

      sockets.push(socket);
      await new Promise((resolve, reject) => {
        socket.once('connect', resolve);
        socket.once('connect_error', reject);
      });

      return socket;
    }

    const emit = (socket, event, payload) => socket.timeout(5000).emitWithAck(event, payload);

    try {
      const a = await account('admin', 'adminA');
      const b = await account('admin', 'adminB');
      const baseline = await call('/admin/stats?days=7', a);
      const teacher = await account('tutor', 'teacher');
      const one = await account('student', 'one');
      const two = await account('student', 'two');
      const parent = await account('parent', 'parent');
      const tutor = await db.Tutor.create({
        userId: teacher.user.id,
        name: teacher.user.name,
        city: tag,
        hourlyRate: 20,
      });
      const s1 = await db.Student.create({
        userId: one.user.id,
        name: one.user.name,
      });
      const s2 = await db.Student.create({
        userId: two.user.id,
        name: two.user.name,
      });

      await s1.setParents([parent.user.id]);

      for (const path of ['/admin/users', '/admin/subjects', '/admin/lessons', '/admin/stats']) {
        await call(path, null, 'GET', undefined, 401);

        for (const user of [teacher, one, parent]) await call(path, user, 'GET', undefined, 403);
      }

      await call('/admin/users?role=invalid', a, 'GET', undefined, 400);
      await call('/admin/users?limit=101', a, 'GET', undefined, 400);
      await call('/admin/users?offset=-1', a, 'GET', undefined, 400);
      await call('/admin/users?role[]=admin', a, 'GET', undefined, 400);
      await call('/admin/stats?days=365', a, 'GET', undefined, 400);

      const listed = await call(`/admin/users?search=${tag}&limit=2&offset=2`, a);

      assert.equal(listed.total, 6);
      assert.equal(listed.items.length, 2);
      assert.equal(new Set(listed.items.map((user) => user.id)).size, 2);
      assert.deepEqual(
        Object.keys(listed.items[0]).sort(),
        ['id', 'name', 'email', 'role', 'isActive', 'mfaEnabled', 'createdAt', 'updatedAt'].sort()
      );
      await call(`/admin/users/${a.user.id}`, a, 'PATCH', { isActive: false }, 409);
      await call(`/admin/users/${a.user.id}`, a, 'PATCH', { role: 'student' }, 409);
      await call(
        `/admin/users/${one.user.id}`,
        a,
        'PATCH',
        { tokenVersion: 0, email: 'other@example.com' },
        400
      );

      let subject = await call(
        '/admin/subjects',
        a,
        'POST',
        { name: tag, description: 'Subject description', iconName: 'book' },
        201
      );

      subjects.push(subject.id);

      const extra = await call('/admin/subjects', a, 'POST', { name: tag + '-unused' }, 201);

      subjects.push(extra.id);
      await call('/admin/subjects', one, 'POST', { name: 'forbidden' }, 403);
      await call('/admin/subjects', a, 'POST', { name: tag }, 409);
      await call('/admin/subjects', a, 'POST', { name: [] }, 400);
      subject = await call(`/admin/subjects/${subject.id}`, a, 'PATCH', {
        name: tag + '-edited',
        expectedUpdatedAt: subject.updatedAt,
      });
      await call(
        `/admin/subjects/${subject.id}`,
        a,
        'PATCH',
        { name: 'stale', expectedUpdatedAt: '2020-01-01T00:00:00Z' },
        409
      );
      await tutor.setSubjects([subject.id]);

      const today = new Date();

      today.setUTCHours(1, 0, 0, 0);

      for (const [status, days] of [
        ['done', 0],
        ['done', 0],
        ['done', -10],
        ['planned', 0],
      ]) {
        const lesson = await db.Lesson.create({
          tutorId: tutor.id,
          subjectId: subject.id,
          topic: tag + '-group',
          status,
          scheduledAt: new Date(+today + days * 86400000),
        });

        lessons.push(lesson.id);
        await lesson.setStudents([s1.id, s2.id]);
      }

      const page = await call(`/admin/lessons?search=${tag}&limit=1`, a);

      assert.equal(page.total, 4);
      assert.equal(page.items.length, 1);
      assert.equal(page.items[0].students.length, 2);

      const next = await call(`/admin/lessons?search=${tag}&limit=1&offset=1`, a);

      assert.notEqual(page.items[0].id, next.items[0].id);
      await call('/admin/lessons?from=bad', a, 'GET', undefined, 400);

      const used = await call(`/admin/subjects?search=${tag}`, a);

      assert.equal(used.items.find((item) => item.id === subject.id).usage.lessons, 4);
      assert.equal(used.items.find((item) => item.id === subject.id).usage.tutors, 1);
      await call(`/admin/subjects/${subject.id}`, a, 'DELETE', {}, 409);
      await call(`/subjects/${subject.id}`, a, 'DELETE', {}, 409);
      assert(await db.Subject.findByPk(subject.id));
      await call(`/admin/subjects/${extra.id}`, a, 'DELETE', {}, 204);
      await call(`/admin/lessons/${lessons[3]}/status`, a, 'PATCH', {
        status: 'cancelled',
        expectedStatus: 'planned',
      });
      await call(
        `/admin/lessons/${lessons[3]}/status`,
        a,
        'PATCH',
        { status: 'done', expectedStatus: 'planned' },
        409
      );
      await call(`/admin/lessons/${lessons[0]}/status`, one, 'PATCH', { status: 'cancelled' }, 403);

      const ts = await socketFor(teacher);
      const ss = await socketFor(two);

      await emit(ts, 'lesson:join', { lessonId: lessons[0], media: false });
      await emit(ss, 'lesson:join', { lessonId: lessons[0], media: false });

      const challenge = await require('../services/mfa').begin(teacher.user.id);
      const disconnected = new Promise((resolve) => ts.once('disconnect', resolve));
      const blocked = await call(`/admin/users/${teacher.user.id}`, a, 'PATCH', {
        isActive: false,
      });

      await disconnected;
      assert.equal(blocked.isActive, false);
      await call('/profile', teacher, 'GET', undefined, 401);

      const refresh = await fetch(base + '/auth/refresh', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `lumio_refresh=${teacher.session.refreshToken}`,
        },
        body: '{}',
      });

      assert.equal(refresh.status, 401);
      assert.equal((await call(`/tutors?search=${tag}`, null)).total, 0);
      await call(`/tutors/${tutor.id}`, null, 'GET', undefined, 404);
      assert(!(await call('/tutors/options', null)).cities.includes(tag));
      await call(
        '/bookings',
        one,
        'POST',
        { tutorId: tutor.id, studentId: s1.id, subjectId: subject.id },
        400
      );
      await call(`/admin/users/${teacher.user.id}`, a, 'PATCH', {
        isActive: true,
      });
      assert.equal((await call(`/tutors?search=${tag}`, null)).total, 1);
      assert((await call('/tutors/options', null)).cities.includes(tag));
      await call('/profile', teacher, 'GET', undefined, 401);
      await assert.rejects(require('../services/mfa').verify(challenge.challengeToken, '000000'), {
        status: 401,
      });

      const promoted = await call(`/admin/users/${one.user.id}`, a, 'PATCH', {
        role: 'tutor',
      });

      assert.equal(promoted.role, 'tutor');
      assert(await db.Tutor.findOne({ where: { userId: one.user.id } }));
      assert(await (await db.Student.findByPk(s1.id)).hasParent(parent.user.id));
      await call('/profile', one, 'GET', undefined, 401);
      await assert.rejects(require('../services/auth').loginSession(one.user.id), { status: 403 });
      await call(`/admin/users/${one.user.id}`, a, 'PATCH', {
        role: 'student',
      });

      const stats = await call('/admin/stats?days=7', a);

      assert.equal(stats.series.length, 7);
      assert.equal(stats.totals.users - baseline.totals.users, 4);
      assert.equal(stats.totals.lessons - baseline.totals.lessons, 4);
      assert.equal(stats.totals.subjects - baseline.totals.subjects, 1);
      assert.equal(stats.totals.completed - baseline.totals.completed, 2);
      assert.equal(stats.totals.activeParticipants - baseline.totals.activeParticipants, 3);
      assert.equal(stats.series.at(-1).done - baseline.series.at(-1).done, 2);
      assert.equal(stats.range.timeZone, 'UTC');

      const results = await Promise.all([
        fetch(`${base}/admin/users/${b.user.id}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${a.session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ role: 'parent' }),
        }),
        fetch(`${base}/admin/users/${a.user.id}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${b.session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ role: 'parent' }),
        }),
      ]);

      assert.equal(results.filter((r) => r.status === 200).length, 1);
      assert(results.some((r) => [401, 403].includes(r.status)));
      assert.equal(
        await db.User.count({
          where: { id: [a.user.id, b.user.id], role: 'admin', isActive: true },
        }),
        1
      );
    } finally {
      sockets.forEach((socket) => socket.disconnect());
      await realtime.close();
      await db.Lesson.destroy({ where: { id: lessons } });
      await db.User.destroy({ where: { id: users } });
      await db.Subject.destroy({ where: { id: subjects } });
      await mongo.close();
      await db.sequelize.close();
    }
  }
);
