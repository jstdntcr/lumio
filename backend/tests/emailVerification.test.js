'use strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';
process.env.REQUIRE_EMAIL_VERIFICATION = 'true';
process.env.SMTP_HOST = 'smtp.example.test';
process.env.SMTP_USER = 'lumio@example.test';
process.env.SMTP_PASSWORD = 'test-mail-password';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const {
  User,
  Student,
  Subject,
  Tutor,
  PendingRegistration,
  EmailOutbox,
  sequelize,
} = require('../models');
const app = require('../app');
const { deliverOne } = require('../services/mail');

test('Password registration activates an account once, after email and password verification', async (t) => {
  assert.match(process.env.DATABASE_URL || '', /test|stage01/);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
  });
  const base = `http://127.0.0.1:${server.address().port}/api/auth`;
  const email = 'email-check@example.test';
  const address = 'tutor-check@example.test';
  const password = 'a-demo-password-123';
  const registration = { name: 'Проверка', email, password, role: 'student', locale: 'ru' };
  const received = [];
  const transport = {
    async sendMail(mail) {
      received.push(mail);
      return { accepted: [mail.to] };
    },
  };
  async function post(path, body, status) {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify(data));
    return { data, cookies: response.headers.getSetCookie().join(' ') };
  }
  const link = (mail) => {
    assert.match(mail.subject, /почт/i);
    assert.ok(mail.html.includes('/auth/verify-email#token='));
    return mail.text.match(/#token=([^\s]+)/)[1];
  };
  async function nextMailFor(recipient) {
    let offset = received.length;
    while (await deliverOne(transport)) {
      const mail = received.slice(offset).find((item) => item.to === recipient);
      if (mail) return mail;
      offset = received.length;
    }
    assert.fail(`No queued mail reached ${recipient}`);
  }

  const start = await post('/register', registration, 202);
  assert.deepEqual(start.data, { emailVerificationRequired: true });
  assert.equal(start.cookies, '');
  assert.equal(await User.count({ where: { email } }), 0);
  await post('/login', { email, password }, 401);
  await post('/register', registration, 202);
  assert.equal(await PendingRegistration.count({ where: { email } }), 1);
  assert.equal(await EmailOutbox.count({ where: { kind: 'email_verification' } }), 1);

  const expired = link(await nextMailFor(email));
  const pending = await PendingRegistration.findOne({ where: { email } });
  await pending.update({
    sentAt: new Date(Date.now() - 65000),
    expiresAt: new Date(Date.now() - 1),
  });
  await post('/register/confirm', { token: expired, password }, 400);
  await post('/register', registration, 202);
  const token = link(await nextMailFor(email));
  assert.notEqual(token, expired);
  await post('/register/confirm', { token: expired, password }, 400);
  await post('/register/confirm', { token, password: 'attacker-password' }, 422);
  assert.equal(await User.count({ where: { email } }), 0);
  const result = await post('/register/confirm', { token, password }, 201);
  assert.ok(result.data.accessToken);
  assert.match(result.cookies, /HttpOnly/i);
  assert.equal(await Student.count({ where: { userId: result.data.user.id } }), 1);
  await post('/register/confirm', { token, password }, 400);

  // The queued account welcome email remains independent of verification.
  assert.doesNotMatch((await nextMailFor(email)).text, /#token=/);
  const subject = await Subject.create({ name: 'Почтовый тест' });
  await post(
    '/register',
    {
      ...registration,
      role: 'tutor',
      email: address,
      city: 'Минск',
      subjectIds: [subject.id],
    },
    202
  );
  assert.equal(await User.count({ where: { email: address } }), 0);
  const tutorToken = link(await nextMailFor(address));
  const tutor = await post('/register/confirm', { token: tutorToken, password }, 202);
  assert.equal(tutor.data.mfaRequired, true);
  assert.equal(tutor.data.setupRequired, true);
  assert.equal(tutor.data.accessToken, undefined);
  const verifiedTutor = await User.findOne({ where: { email: address } });
  assert.ok(await Tutor.findOne({ where: { userId: verifiedTutor.id } }));

  process.env.SMTP_HOST = '';
  await post('/register', { ...registration, email: 'mail-off@example.test' }, 503);
  assert.equal(await PendingRegistration.count({ where: { email: 'mail-off@example.test' } }), 0);
});
