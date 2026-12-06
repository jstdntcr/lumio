'use strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'ux-improvements-access-secret-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'ux-improvements-refresh-secret-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const sharp = require('sharp');
const db = require('../models');
const mongo = require('../config/mongo');
const { ChatMessage } = require('../mongo');
const app = require('../app');
const notifications = require('../services/notifications');
const mail = require('../services/mail');

test('phone and booking date validation', () => {
  const { phone, futureTime, timestamp } = require('../services/input');
  for (const value of ['+375 (29) 123-45-67', '80291234567', '', null])
    assert.equal(phone(value), true, String(value));
  for (const value of ['123', '123abc4567', '+1234567890123456', '++375291234567'])
    assert.equal(phone(value), false, String(value));
  assert.equal(timestamp('222222-02-22T14:22:00Z'), false);
  assert.equal(futureTime(new Date(Date.now() + 86400000).toISOString()), true);
  assert.equal(futureTime(new Date(Date.now() + 400 * 86400000).toISOString()), false);
});

test(
  'UX: avatar, owned message edits, admin IDs/exports, material provenance and reliable email queue',
  { timeout: 90000 },
  async (t) => {
    assert.match(process.env.DATABASE_URL || '', /test|stage/);
    assert.match(process.env.MONGO_URI || '', /test|stage/);
    await mongo.connect();
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-ux-test-'));
    process.env.UPLOAD_DIR = directory;
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${server.address().port}/api`;
    const actors = [];
    const lessonIds = [];
    let subject;
    const sent = [];
    const transport = {
      sendMail: async (message) => {
        sent.push(message);
        return { accepted: [message.to] };
      },
    };
    async function account(role, name) {
      const user = await db.User.create({
        role,
        name,
        email: `${Date.now()}-${name}@example.com`,
        locale: role === 'parent' ? 'be' : role === 'student' ? 'en' : 'ru',
      });
      const profile =
        role === 'tutor'
          ? await db.Tutor.create({ userId: user.id, name })
          : role === 'student'
            ? await db.Student.create({ userId: user.id, name })
            : null;
      const actor = {
        user,
        profile,
        session: await require('./helpers/session').loginSession(user.id),
      };
      actors.push(actor);
      return actor;
    }
    async function call(url, actor, method = 'GET', body, expected = 200) {
      const multipart = body instanceof FormData;
      const response = await fetch(base + url, {
        method,
        headers: {
          ...(actor ? { Authorization: `Bearer ${actor.session.accessToken}` } : {}),
          ...(multipart ? {} : { 'Content-Type': 'application/json' }),
        },
        body: ['GET', 'HEAD'].includes(method)
          ? undefined
          : multipart
            ? body
            : JSON.stringify(body || {}),
      });
      const content = response.headers.get('content-type') || '';
      const value =
        response.status === 204
          ? null
          : content.includes('application/json')
            ? await response.json()
            : Buffer.from(await response.arrayBuffer());
      assert.equal(response.status, expected, JSON.stringify(value));
      return { value, response };
    }
    const upload = (buffer, type = 'image/png') => {
      const data = new FormData();
      data.append('avatar', new Blob([buffer], { type }), 'photo.png');
      return data;
    };
    try {
      const admin = await account('admin', 'ux-admin');
      const tutor = await account('tutor', 'ux-tutor');
      const student = await account('student', 'ux-student');
      const other = await account('student', 'ux-other');
      const parent = await account('parent', 'ux-parent');
      await student.profile.addParent(parent.user.id);
      subject = await db.Subject.create({ name: `UX-${Date.now()}` });
      await tutor.profile.setSubjects([subject.id]);
      const future = new Date(Date.now() + 2 * 86400000).toISOString();
      const lesson = await db.Lesson.create({
        tutorId: tutor.profile.id,
        subjectId: subject.id,
        topic: 'UX lesson',
        scheduledAt: future,
        durationMinutes: 60,
      });
      lessonIds.push(lesson.id);
      await lesson.setStudents([student.profile.id, other.profile.id]);

      await t.test(
        'avatar is decoded, resized, public and synchronized; invalid images are rejected',
        async () => {
          const bytes = await sharp({
            create: { width: 800, height: 600, channels: 3, background: '#c67139' },
          })
            .png()
            .toBuffer();
          const { value: user } = await call('/profile/avatar', tutor, 'POST', upload(bytes));
          assert.match(user.avatarUrl, /^\/api\/avatars\/[\d]+-[\da-f-]{36}\.webp$/);
          await tutor.profile.reload();
          assert.equal(tutor.profile.photoUrl, user.avatarUrl);
          const result = await call(user.avatarUrl.slice(4), null);
          assert.equal(result.response.headers.get('content-type'), 'image/webp');
          const metadata = await sharp(result.value).metadata();
          assert.equal(metadata.width, 512);
          assert.equal(metadata.height, 512);
          assert.equal(metadata.exif, undefined);
          await call(
            '/profile/avatar',
            tutor,
            'POST',
            upload(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/png'),
            400
          );
          await call(
            '/profile/avatar',
            student,
            'POST',
            upload(Buffer.alloc(6 * 1024 * 1024)),
            413
          );
          await call('/profile/avatar', null, 'POST', upload(bytes), 401);
          await call('/profile/avatar', student, 'DELETE');
          await call(user.avatarUrl.slice(4), null);
          await call('/profile/avatar', tutor, 'DELETE');
          await call(user.avatarUrl.slice(4), null, 'GET', undefined, 404);
        }
      );

      await t.test('profile and booking validation also apply to direct API requests', async () => {
        await call('/profile', student, 'PATCH', { profile: { phone: '123abc' } }, 400);
        await call('/profile', student, 'PATCH', { profile: { phone: '+375 (29) 123-45-67' } });
        await call('/profile', student, 'PATCH', { name: '   ' }, 400);
        await call('/profile', student, 'PATCH', { profile: { grade: 12 } }, 400);
        for (const requestedAt of [
          '222222-02-22T14:22:00Z',
          new Date(Date.now() + 400 * 86400000).toISOString(),
        ])
          await call(
            '/bookings',
            student,
            'POST',
            {
              tutorId: tutor.profile.id,
              studentId: student.profile.id,
              subjectId: subject.id,
              requestedAt,
              message: 'Goal',
            },
            400
          );
      });

      let message;
      await t.test(
        'only authors edit messages; stale edits conflict and publish updates',
        async () => {
          message = (
            await call(
              `/lessons/${lesson.id}/messages`,
              student,
              'POST',
              {
                text: 'Original',
                clientMessageId: `ux-${Date.now()}`,
              },
              201
            )
          ).value;
          const changes = [];
          const unsubscribe = require('../realtime/events').subscribe('chat:updated', (value) =>
            changes.push(value)
          );
          try {
            const edited = (
              await call(`/lessons/${lesson.id}/messages/${message._id}`, student, 'PATCH', {
                text: 'Edited',
                expectedText: 'Original',
              })
            ).value;
            assert.equal(edited.text, 'Edited');
            assert.ok(edited.editedAt);
            assert.equal(changes.length, 1);
            await call(
              `/lessons/${lesson.id}/messages/${message._id}`,
              other,
              'PATCH',
              { text: 'Foreign edit', expectedText: 'Edited' },
              403
            );
            await call(
              `/lessons/${lesson.id}/messages/${message._id}`,
              admin,
              'PATCH',
              { text: 'Admin edit', expectedText: 'Edited' },
              403
            );
            await call(
              `/lessons/${lesson.id}/messages/${message._id}`,
              student,
              'PATCH',
              { text: 'Stale', expectedText: 'Original' },
              409
            );
            await call(
              `/lessons/${lesson.id}/messages/${message._id}`,
              student,
              'PATCH',
              { text: ' ', expectedText: 'Edited' },
              400
            );
            assert.equal((await ChatMessage.findById(message._id)).text, 'Edited');
          } finally {
            unsubscribe();
          }
        }
      );

      let booking;
      await t.test(
        'booking notifications are atomic, deduplicated and include student and parent decisions',
        async () => {
          booking = (
            await call(
              '/bookings',
              student,
              'POST',
              {
                tutorId: tutor.profile.id,
                studentId: student.profile.id,
                subjectId: subject.id,
                requestedAt: future,
                message: 'Learn',
              },
              201
            )
          ).value;
          const pending = await db.EmailOutbox.findOne({
            where: { kind: 'booking_requested', recipientId: tutor.user.id },
          });
          assert.ok(pending);
          for (let count = 0; count < 25 && (await mail.deliverOne(transport)); count++) {}
          assert.ok(
            sent.some(
              (item) => item.to === tutor.user.email && item.subject.includes('Новая заявка')
            )
          );
          await call(`/bookings/${booking.id}/status`, tutor, 'PATCH', {
            status: 'accepted',
            topic: 'Approved lesson',
            scheduledAt: future,
            durationMinutes: 60,
          });
          await bookingReload();
          const count = await db.EmailOutbox.count();
          await call(`/bookings/${booking.id}/status`, tutor, 'PATCH', { status: 'accepted' });
          assert.equal(await db.EmailOutbox.count(), count);
          assert.equal(
            await db.EmailOutbox.count({
              where: { kind: 'booking_resolved', recipientId: [student.user.id, parent.user.id] },
            }),
            2
          );
          for (let index = 0; index < 25 && (await mail.deliverOne(transport)); index++) {}
          assert.ok(
            sent.some((item) => item.to === student.user.email && item.text.includes('accepted'))
          );
          assert.ok(
            sent.some((item) => item.to === parent.user.email && item.text.includes('ўхвалена'))
          );
        }
      );
      async function bookingReload() {
        const fresh = await db.Booking.findByPk(booking.id);
        if (fresh.lessonId) lessonIds.push(fresh.lessonId);
      }

      let material;
      await t.test('material uploader and lesson filters preserve authorization', async () => {
        material = (
          await call(
            '/materials',
            tutor,
            'POST',
            {
              title: 'UX material',
              type: 'link',
              fileUrl: 'https://example.com/lesson',
              tutorId: tutor.profile.id,
              subjectId: subject.id,
              lessonIds: [lesson.id],
            },
            201
          )
        ).value;
        assert.equal(material.uploadedBy, tutor.user.id);
        const items = (
          await call(`/materials?uploadedBy=${tutor.user.id}&lessonId=${lesson.id}`, admin)
        ).value;
        assert.ok(
          items.some((item) => item.id === material.id && item.uploader.id === tutor.user.id)
        );
        assert.equal((await call(`/materials?uploadedBy=${other.user.id}`, admin)).value.length, 0);
        assert.ok(
          await db.EmailOutbox.findOne({
            where: { kind: 'material_added', recipientId: student.user.id },
          })
        );
      });

      await t.test(
        'admin entity inspection and CSV/JSON export exclude security secrets',
        async () => {
          await call('/admin/entities?entity=users', student, 'GET', undefined, 403);
          const user = (await call(`/admin/entities?entity=users&id=${student.user.id}`, admin))
            .value;
          assert.equal(user.items.length, 1);
          assert.equal(user.items[0].id, student.user.id);
          for (const key of [
            'passwordHash',
            'mfaSecret',
            'mfaRecoveryCodes',
            'refreshToken',
            'tokenVersion',
          ])
            assert.ok(!JSON.stringify(user).includes(key));
          assert.equal(
            (await call(`/admin/entities?entity=messages&id=${message._id}`, admin)).value.items[0]
              .text,
            'Edited'
          );
          await call('/admin/entities?entity=constructor', admin, 'GET', undefined, 400);
          await call('/admin/entities?entity=users&id=1abc', admin, 'GET', undefined, 400);
          await call('/admin/entities?entity=messages&id=invalid', admin, 'GET', undefined, 400);
          const result = await call('/admin/stats/export?days=7&format=csv', admin);
          assert.ok(result.value.toString().includes('registrations'));
          assert.ok(!result.value.toString().includes(student.user.email));
          assert.match(result.response.headers.get('content-disposition'), /\.csv/);
          const stats = (await call('/admin/stats/export?days=7&format=json', admin)).value;
          assert.equal(stats.range.days, 7);
          assert.equal(stats.series.length, 7);
          await call('/admin/stats/export?format=xml', admin, 'GET', undefined, 400);
        }
      );

      await t.test(
        'failed email retries preserve sanitized state and concurrent workers claim only once',
        async () => {
          await db.EmailOutbox.update(
            { nextAttemptAt: new Date(Date.now() + 86400000) },
            { where: { status: 'pending' } }
          );
          const job = await db.EmailOutbox.create({
            recipientId: student.user.id,
            kind: 'account_changed',
            payload: { action: 'role_updated' },
            eventKey: `retry-${Date.now()}`,
            nextAttemptAt: new Date(Date.now() - 86400000),
          });
          await mail.deliverOne({
            sendMail: async () => {
              throw Object.assign(new Error('Do not persist this secret'), { code: 'EAUTH' });
            },
          });
          await job.reload();
          assert.equal(job.status, 'pending');
          assert.equal(job.lastError, 'EAUTH');
          assert.equal(job.attempts, 1);
          await job.update({ nextAttemptAt: new Date(Date.now() - 86400000) });
          let delivered = 0;
          const capture = {
            sendMail: async () => {
              delivered++;
              return { accepted: [student.user.email] };
            },
          };
          await Promise.all([mail.deliverOne(capture), mail.deliverOne(capture)]);
          await job.reload();
          assert.equal(delivered, 1);
          assert.equal(job.status, 'sent');
          const before = await db.EmailOutbox.count();
          await assert.rejects(
            db.sequelize.transaction(async (transaction) => {
              await notifications.accountChanged(
                student.user.id,
                'registered',
                'rollback',
                transaction
              );
              throw Error('rollback');
            })
          );
          assert.equal(await db.EmailOutbox.count(), before);
          assert.ok(
            sent.every(
              (item) => !item.text.includes('password123') && !item.text.includes('Edited')
            )
          );
        }
      );
    } finally {
      await ChatMessage.deleteMany({ lessonId: lessonIds });
      await db.Booking.destroy({
        where: {
          tutorId: actors
            .filter((actor) => actor.profile && actor.user.role === 'tutor')
            .map((actor) => actor.profile.id),
        },
      });
      await db.Material.destroy({ where: { uploadedBy: actors.map((actor) => actor.user.id) } });
      await db.Lesson.destroy({ where: { id: lessonIds } });
      await db.Tutor.destroy({ where: { userId: actors.map((actor) => actor.user.id) } });
      await db.Student.destroy({ where: { userId: actors.map((actor) => actor.user.id) } });
      await db.User.destroy({ where: { id: actors.map((actor) => actor.user.id) } });
      if (subject) await subject.destroy();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(directory, { recursive: true, force: true });
      await mongo.close();
      await db.sequelize.close();
    }
  }
);
