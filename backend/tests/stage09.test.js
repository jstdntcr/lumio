'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'stage09-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'stage09-refresh-secret-at-least-32-characters';

process.env.MFA_ENCRYPTION_KEY = '9876543210abcdef'.repeat(4);

process.env.GOOGLE_CLIENT_ID = 'test-client';

process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/auth/google/callback';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const OTPAuth = require('otpauth');
const bcrypt = require('bcrypt');
const { createHash } = require('node:crypto');
const db = require('../models');
const app = require('../app');
const google = require('../services/google');
const mfa = require('../services/mfa');
const auth = require('../services/auth');
const otp = (secret) =>
  new OTPAuth.TOTP({
    secret: OTPAuth.Secret.fromBase32(secret),
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
  });

test('RFC 6238 configuration uses SHA1, six digits and 30-second steps', () => {
  const secret = new OTPAuth.Secret({
    buffer: Buffer.from('12345678901234567890'),
  }).base32;

  assert.equal(mfa.counter(secret, '287082', 'test@example.com', 59000), 1);
  assert.equal(mfa.counter(secret, '287082', 'test@example.com', 180000), null);
  assert.equal(mfa.counter(secret, '123', 'test@example.com', 59000), null);
});

test('Stage 9: registration, mandatory MFA, replay protection, recovery and Google browser return', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage/);

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const prefix = `stage09-${Date.now()}`;
  const ids = [];
  const exchange = google.exchange;

  async function call(path, { method = 'GET', body, token, cookie } = {}, status = 200) {
    const response = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    const data = [204, 302].includes(response.status) ? null : await response.json();

    assert.equal(response.status, status, `Unexpected status for ${path}: ${data?.error || ''}`);

    return {
      data,
      response,
      cookie: response.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; '),
    };
  }

  async function signIn(email) {
    return call(
      '/api/auth/login',
      { method: 'POST', body: { email, password: 'password123' } },
      202
    );
  }

  async function setup(challenge) {
    return (
      await call('/api/auth/mfa/setup', {
        method: 'POST',
        body: { challengeToken: challenge.challengeToken },
      })
    ).data;
  }

  try {
    const student = await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          role: 'student',
          name: 'Student',
          email: `${prefix}-student@example.com`,
          password: 'password123',
          grade: 9,
          goal: 'Learn',
          locale: 'en',
          currency: 'USD',
          mfaEnabled: true,
        },
      },
      201
    );

    ids.push(student.data.user.id);
    assert.equal(student.data.user.mfaRequired, false);
    assert.equal(student.data.user.mfaEnabled, false);
    assert.equal(student.data.user.locale, 'en');

    const profile = await db.Student.findOne({
      where: { userId: student.data.user.id },
    });

    assert.equal(profile.grade, 9);
    assert.equal(profile.goal, 'Learn');
    await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          role: 'admin',
          name: 'Fake',
          email: `${prefix}-fake@example.com`,
          password: 'password123',
        },
      },
      400
    );

    const teacher = await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          role: 'tutor',
          name: 'Teacher',
          email: `${prefix}-tutor@example.com`,
          password: 'password123',
          subjectIds: [1],
          city: 'Минск',
          locale: 'be',
          currency: 'EUR',
        },
      },
      202
    );
    const row = await db.User.scope('withSecrets').findOne({
      where: { email: `${prefix}-tutor@example.com` },
    });

    ids.push(row.id);
    assert.equal(teacher.data.setupRequired, true);
    assert.equal(teacher.data.accessToken, undefined);
    assert.equal(teacher.data.user, undefined);
    assert(!teacher.cookie.match(/lumio_refresh=ey/));
    await call('/api/auth/me', { token: teacher.data.challengeToken }, 401);
    await assert.rejects(() => auth.loginSession(row.id), { status: 403 });

    const initial = await setup(teacher.data);
    const again = await setup(teacher.data);

    assert.equal(initial.secret, again.secret);
    assert(initial.qrCode.startsWith('data:image/png;base64,'));
    await row.reload();
    assert(row.mfaPendingSecret && !row.mfaPendingSecret.includes(initial.secret));
    assert.equal(row.mfaSecret, null);

    const publicRow = await db.User.findByPk(row.id);

    for (const key of ['mfaSecret', 'mfaPendingSecret', 'mfaRecoveryCodes', 'mfaChallengeHash'])
      assert.equal(publicRow.toJSON()[key], undefined);

    const current = otp(initial.secret).generate();
    const bad = current === '000000' ? '111111' : '000000';

    await call(
      '/api/auth/mfa/verify',
      {
        method: 'POST',
        body: { challengeToken: teacher.data.challengeToken, code: bad },
      },
      422
    );

    const ready = await call('/api/auth/mfa/verify', {
      method: 'POST',
      body: { challengeToken: teacher.data.challengeToken, code: current },
    });

    assert.equal(ready.data.user.mfaRequired, true);
    assert.equal(ready.data.recoveryCodes.length, 8);
    assert.equal(new Set(ready.data.recoveryCodes).size, 8);
    assert.equal(jwt.decode(ready.data.accessToken).mfa, true);
    await row.reload();
    assert(row.mfaSecret && !row.mfaSecret.includes(initial.secret));
    assert(!row.mfaRecoveryCodes.some((value) => ready.data.recoveryCodes.includes(value)));
    assert.equal(row.mfaPendingSecret, null);
    await call(
      '/api/auth/mfa/verify',
      {
        method: 'POST',
        body: { challengeToken: teacher.data.challengeToken, code: current },
      },
      401
    );
    await call('/api/auth/me', { token: ready.data.accessToken });

    const legacy = jwt.sign({ type: 'access', ver: row.tokenVersion }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      issuer: 'lumio',
      audience: 'lumio-api',
      subject: String(row.id),
      expiresIn: '15m',
    });

    await call('/api/auth/me', { token: legacy }, 401);

    const oldRefresh = jwt.sign(
      { type: 'refresh', ver: row.tokenVersion },
      process.env.JWT_REFRESH_SECRET,
      {
        algorithm: 'HS256',
        issuer: 'lumio',
        audience: 'lumio-refresh',
        subject: String(row.id),
        expiresIn: '7d',
      }
    );
    const hash = row.refreshToken;

    await row.update({
      refreshToken: createHash('sha256').update(oldRefresh).digest('hex'),
    });
    await call('/api/auth/refresh', { method: 'POST', cookie: `lumio_refresh=${oldRefresh}` }, 401);
    await row.update({ refreshToken: hash });

    const pending = await signIn(row.email);

    assert.equal(pending.data.setupRequired, false);
    await call(
      '/api/auth/mfa/setup',
      { method: 'POST', body: { challengeToken: pending.data.challengeToken } },
      400
    );
    await call(
      '/api/auth/mfa/verify',
      {
        method: 'POST',
        body: { challengeToken: pending.data.challengeToken, code: current },
      },
      422
    );

    const future = otp(initial.secret).generate({
      timestamp: Date.now() + 30000,
    });
    const signed = await call('/api/auth/mfa/verify', {
      method: 'POST',
      body: { challengeToken: pending.data.challengeToken, code: future },
    });

    await call('/api/auth/me', { token: ready.data.accessToken }, 401);

    let regenerated;
    const clock = Date.now;

    try {
      Date.now = () => clock() + 60000;
      regenerated = await call('/api/auth/mfa/recovery-codes', {
        method: 'POST',
        token: signed.data.accessToken,
        body: { code: otp(initial.secret).generate({ timestamp: Date.now() }) },
      });
    } finally {
      Date.now = clock;
    }

    const recovering = await signIn(row.email);

    await call(
      '/api/auth/mfa/recover',
      {
        method: 'POST',
        body: {
          challengeToken: recovering.data.challengeToken,
          code: ready.data.recoveryCodes[0],
        },
      },
      422
    );

    const reset = await call('/api/auth/mfa/recover', {
      method: 'POST',
      body: {
        challengeToken: recovering.data.challengeToken,
        code: regenerated.data.recoveryCodes[0],
      },
    });

    assert.equal(reset.data.setupRequired, true);
    assert.equal(reset.data.accessToken, undefined);
    await call('/api/auth/me', { token: signed.data.accessToken }, 401);
    await call('/api/auth/refresh', { method: 'POST', cookie: signed.cookie }, 401);

    const replacement = await setup(reset.data);

    assert.notEqual(replacement.secret, initial.secret);

    const restored = await call('/api/auth/mfa/verify', {
      method: 'POST',
      body: {
        challengeToken: reset.data.challengeToken,
        code: otp(replacement.secret).generate(),
      },
    });

    await call('/api/auth/me', { token: restored.data.accessToken });

    const admin = await db.User.create({
      role: 'admin',
      name: 'Admin',
      email: `${prefix}-admin@example.com`,
      passwordHash: await bcrypt.hash('password123', 12),
    });

    ids.push(admin.id);

    const adminPending = await signIn(admin.email);
    const adminSetup = await setup(adminPending.data);
    const adminBad = otp(adminSetup.secret).generate() === '000000' ? '111111' : '000000';

    for (let index = 0; index < 5; index++)
      await call(
        '/api/auth/mfa/verify',
        {
          method: 'POST',
          body: {
            challengeToken: adminPending.data.challengeToken,
            code: adminBad,
          },
        },
        index === 4 ? 429 : 422
      );

    await call(
      '/api/auth/login',
      { method: 'POST', body: { email: admin.email, password: 'password123' } },
      429
    );

    const start = await call(
      '/api/auth/google?flow=browser&role=tutor&returnTo=%2Fmaterials',
      {},
      302
    );
    const state = jwt.decode(start.cookie.split('=')[1]);

    google.exchange = async () => ({
      sub: prefix,
      email: `${prefix}-google@example.com`,
      name: 'Google Tutor',
      email_verified: true,
      nonce: state.nonce,
    });

    const callback = await call(
      `/api/auth/google/callback?state=${state.state}&code=test`,
      { cookie: start.cookie },
      302
    );

    assert.equal(new URL(callback.response.headers.get('location')).pathname, '/auth/callback');
    assert.equal(new URL(callback.response.headers.get('location')).search, '');
    assert.match(callback.response.headers.get('set-cookie'), /HttpOnly/);

    const completed = await call(
      '/api/auth/google/complete',
      { method: 'POST', cookie: callback.cookie },
      202
    );

    assert.equal(completed.data.mfaRequired, true);
    assert.equal(completed.data.returnTo, '/profile');

    const googleUser = await db.User.findOne({
      where: { email: `${prefix}-google@example.com` },
    });

    ids.push(googleUser.id);

    const cancelStart = await call(
      '/api/auth/google?flow=browser&returnTo=https://evil.example',
      {},
      302
    );
    const cancelState = jwt.decode(cancelStart.cookie.split('=')[1]);
    const cancelled = await call(
      `/api/auth/google/callback?state=${cancelState.state}&error=access_denied`,
      { cookie: cancelStart.cookie },
      302
    );
    const error = await call(
      '/api/auth/google/complete',
      { method: 'POST', cookie: cancelled.cookie },
      400
    );

    assert.equal(error.data.code, 'google_cancelled');
  } finally {
    google.exchange = exchange;
    await db.User.destroy({ where: { id: ids } });
    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
  }
});
