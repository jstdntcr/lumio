'use strict';
// Run only against a disposable migrated and seeded database.
process.env.NODE_ENV = 'test';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const app = require('../app');
const db = require('../models');

test('Stage 0–1: seeded PostgreSQL and HTTP API', async () => {
  assert.match(process.env.DATABASE_URL || '', /stage01|test/, 'Use a disposable test database');
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  async function call(path, method = 'GET', body, status = 200) {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = res.status === 204 ? null : await res.json();
    assert.equal(res.status, status, JSON.stringify(data));
    return data;
  }
  const users = [];
  const created = [];
  try {
    await call('/health');
    for (const resource of ['subjects','tutors','students','lessons','bookings','materials']) await call(`/api/${resource}`);
    const page = await call('/api/tutors?limit=999&offset=0');
    assert.equal(page.limit, 50);
    assert.equal(page.offset, 0);
    assert.equal((await call('/api/tutors?search=Петрова')).items[0].name, 'Анна Петрова');
    for (const path of ['/api/tutors?limit=-1','/api/tutors?subjectId=1abc','/api/tutors?order[x]=ASC','/api/lessons?from=oops','/api/lessons?status=oops','/api/bookings/nope']) await call(path, 'GET', undefined, 400);
    await call('/api/subjects/999999', 'GET', undefined, 404);
    await call('/api/subjects', 'POST', { name: 12 }, 400);
    await call('/api/subjects', 'POST', { name: 'Математика' }, 400);
    const subject = await call('/api/subjects', 'POST', { name: `Test ${Date.now()}` }, 201);
    created.push(['subjects',subject.id]);
    await call(`/api/subjects/${subject.id}`, 'PUT', { description: 'Updated', id: 999999 });
    assert.equal((await call(`/api/subjects/${subject.id}`)).id, subject.id);
    for (const role of ['tutor','student','parent']) users.push(await db.User.create({ email: `${role}-${Date.now()}@example.com`, role }));
    const tutor = await call('/api/tutors', 'POST', { name: 'Test Tutor', userId: users[0].id, subjectId: subject.id }, 201);
    created.push(['tutors',tutor.id]);
    const student = await call('/api/students', 'POST', { name: 'Test Student', userId: users[1].id, parentId: users[2].id }, 201);
    created.push(['students',student.id]);
    assert.equal((await users[2].getChildren()).length, 1);
    await call(`/api/tutors/${tutor.id}`, 'PUT', { city: 'Минск' });
    await call(`/api/students/${student.id}`, 'PUT', { grade: 11 });
    const payload = { tutorId: tutor.id, studentId: student.id, subjectId: subject.id };
    await call('/api/lessons', 'POST', { ...payload, topic: 'Invalid', scheduledAt: 'oops' }, 400);
    await call('/api/lessons', 'POST', { ...payload, studentId: 999999, topic: 'FK', scheduledAt: new Date().toISOString() }, 400);
    const booking = await call('/api/bookings', 'POST', { ...payload, requestedAt: new Date().toISOString() }, 201);
    created.push(['bookings',booking.id]);
    assert.equal(booking.subject.id, subject.id);
    await call(`/api/bookings/${booking.id}/status`, 'PATCH', { status: 'accepted' }, 400);
    assert.equal((await call(`/api/bookings/${booking.id}`)).status, 'pending');
    const results = await Promise.all([1,2].map(() => call(`/api/bookings/${booking.id}/status`, 'PATCH', { status: 'accepted', topic: 'Trial' })));
    assert.equal(results[0].lessonId, results[1].lessonId);
    const lessonId = results[0].lessonId;
    created.push(['lessons',lessonId]);
    assert.equal(await db.Lesson.count({ where: { tutorId: tutor.id } }), 1);
    await call(`/api/bookings/${booking.id}/status`, 'PATCH', { status: 'rejected' }, 409);
    await call(`/api/lessons/${lessonId}`, 'PUT', { notes: 'Updated' });
    await call(`/api/lessons/${lessonId}/status`, 'PATCH', { status: 'done' });
    const material = await call('/api/materials', 'POST', { title: 'Test', fileUrl: 'https://example.com/test.pdf', tutorId: tutor.id, lessonId, subjectId: subject.id }, 201);
    created.push(['materials',material.id]);
    await call(`/api/materials/${material.id}`, 'PUT', { title: 'Updated' });
    assert.equal((await call(`/api/materials?lessonId=${lessonId}`)).length, 1);
    for (const [resource,id] of [...created].reverse()) {
      await call(`/api/${resource}/${id}`);
      await call(`/api/${resource}/${id}`, 'DELETE', undefined, 204);
    }
    created.length = 0;
  } finally {
    for (const [resource,id] of [...created].reverse()) await fetch(`${base}/api/${resource}/${id}`, { method: 'DELETE' });
    for (const user of users) await user.destroy();
    await new Promise(resolve => server.close(resolve));
    await db.sequelize.close();
  }
});
