'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';

process.env.GOOGLE_CLIENT_ID = 'test-client';

process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/auth/google/callback';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const db = require('../models');
const app = require('../app');
const google = require('../services/google');
const sessionService = require('../services/auth');

test('Authentication, OAuth, token rotation and resource ownership', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage01/);

  const server = app.listen(0, '127.0.0.1');

  await new Promise((resolve) => server.once('listening', resolve));

  const base = `http://127.0.0.1:${server.address().port}`;
  const userIds = [];
  const materials = [];
  const exchange = google.exchange;
  const prefix = `auth-${Date.now()}`;

  async function call(path, { method = 'GET', body, token, cookie, origin } = {}, status = 200) {
    const response = await fetch(base + path, {
      method,
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...(origin ? { Origin: origin } : {}),
      },
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });
    const data = response.status === 204 || response.status === 302 ? null : await response.json();

    assert.equal(response.status, status, JSON.stringify(data));

    return {
      data,
      response,
      cookie: response.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; '),
    };
  }

  const register = async (role) => {
    let result = await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          email: `${prefix}-${role}@example.com`,
          password: 'password123',
          name: role,
          role,
          ...(role === 'tutor' ? { subjectIds: [1], city: 'Минск' } : {}),
        },
      },
      role === 'tutor' ? 202 : 201
    );

    if (result.data.mfaRequired) {
      const challengeToken = result.data.challengeToken;
      const setup = await call('/api/auth/mfa/setup', {
        method: 'POST',
        body: { challengeToken },
      });
      const OTPAuth = require('otpauth');

      result = await call('/api/auth/mfa/verify', {
        method: 'POST',
        body: {
          challengeToken,
          code: new OTPAuth.TOTP({
            secret: OTPAuth.Secret.fromBase32(setup.data.secret),
            digits: 6,
            period: 30,
          }).generate(),
        },
      });
    }

    userIds.push(result.data.user.id);
    assert(!JSON.stringify(result.data).includes('passwordHash'));
    assert(!JSON.stringify(result.data).includes('refreshToken'));
    assert.match(result.response.headers.get('set-cookie'), /HttpOnly/);

    return result;
  };

  try {
    const admin = await require('./helpers/session').loginSession(1);

    await call('/api/tutors');
    await call('/api/subjects');
    await call('/api/lessons', {}, 401);
    await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          email: 'admin2@example.com',
          name: 'Admin',
          role: 'admin',
          password: 'password123',
        },
      },
      400
    );
    await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          email: `${prefix}-invalid@example.com`,
          password: 'password123',
          name: 'Invalid Tutor',
          role: 'tutor',
          subjectIds: [999999],
        },
      },
      400
    );
    assert.equal(
      await db.User.count({
        where: { email: `${prefix}-invalid@example.com` },
      }),
      0
    );

    const student = await register('student');
    const tutor = await register('tutor');
    const parent = await register('parent');
    const studentId = (await db.Student.findOne({ where: { userId: student.data.user.id } })).id;
    const tutorId = (await db.Tutor.findOne({ where: { userId: tutor.data.user.id } })).id;
    const studentToken = student.data.accessToken;
    const tutorToken = tutor.data.accessToken;
    const parentToken = parent.data.accessToken;

    await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          email: `${prefix}-STUDENT@example.com`,
          name: 'Duplicate',
          role: 'student',
          password: 'password123',
        },
      },
      409
    );
    await call(
      '/api/auth/login',
      {
        method: 'POST',
        body: {
          email: `${prefix}-student@example.com`,
          password: 'wrong-password',
        },
      },
      401
    );
    await call(
      '/api/auth/login',
      {
        method: 'POST',
        body: { email: 'missing@example.com', password: 'wrong-password' },
      },
      401
    );
    await call(
      '/api/subjects',
      { method: 'POST', token: tutorToken, body: { name: 'Forbidden' } },
      403
    );
    await call('/api/students/1', { token: studentToken }, 403);
    assert.equal((await call('/api/lessons', { token: studentToken })).data.total, 0);
    await call(
      `/api/students/${studentId}`,
      {
        method: 'PUT',
        token: studentToken,
        body: { parentIds: [parent.data.user.id] },
      },
      403
    );
    await call(`/api/students/${studentId}`, {
      method: 'PUT',
      token: admin.accessToken,
      body: { parentIds: [parent.data.user.id] },
    });

    const lesson = await call(
      '/api/lessons',
      {
        method: 'POST',
        token: tutorToken,
        body: {
          tutorId,
          studentIds: [studentId, 1],
          subjectId: 1,
          topic: 'Protected group',
          scheduledAt: new Date().toISOString(),
        },
      },
      201
    );
    const lessonId = lesson.data.id;

    await call(
      '/api/lessons',
      {
        method: 'POST',
        token: tutorToken,
        body: {
          tutorId: 1,
          studentIds: [studentId],
          topic: 'Impersonation',
          scheduledAt: new Date().toISOString(),
        },
      },
      403
    );

    const visible = await call('/api/lessons', { token: studentToken });

    assert.equal(visible.data.total, 1);
    assert.equal(visible.data.items[0].students.length, 2);
    assert.equal((await call('/api/lessons', { token: parentToken })).data.total, 1);
    await call('/api/lessons/1', { token: tutorToken }, 403);
    await call(
      `/api/lessons/${lessonId}`,
      { method: 'PUT', token: studentToken, body: { topic: 'Forbidden' } },
      403
    );

    const material = await call(
      '/api/materials',
      {
        method: 'POST',
        token: tutorToken,
        body: {
          tutorId,
          title: 'Private',
          type: 'link',
          fileUrl: 'https://example.com/private.pdf',
          lessonIds: [lessonId],
        },
      },
      201
    );

    materials.push(material.data.id);
    assert.equal((await call('/api/materials', { token: parentToken })).data.length, 1);
    await call('/api/materials/1', { token: studentToken }, 403);
    await call(
      `/api/materials/${material.data.id}`,
      { method: 'PUT', token: tutorToken, body: { lessonIds: [1] } },
      403
    );
    await call(
      '/api/bookings',
      { method: 'POST', token: studentToken, body: { tutorId, studentId: 1 } },
      403
    );

    const booking = await call(
      '/api/bookings',
      {
        method: 'POST',
        token: studentToken,
        body: { tutorId, studentId, subjectId: 1 },
      },
      201
    );

    await call(
      `/api/bookings/${booking.data.id}/status`,
      {
        method: 'PATCH',
        token: studentToken,
        body: { status: 'accepted', lessonId },
      },
      403
    );
    await call(`/api/bookings/${booking.data.id}/status`, {
      method: 'PATCH',
      token: tutorToken,
      body: { status: 'accepted', lessonId },
    });
    await call('/api/profile', {
      method: 'PATCH',
      token: studentToken,
      body: { locale: 'be', currency: 'EUR', role: 'admin' },
    });

    const me = (await call('/api/auth/me', { token: studentToken })).data;

    assert.equal(me.role, 'student');
    assert.equal(me.locale, 'be');
    assert.equal(me.currency, 'EUR');

    const secret = await db.User.scope('withSecrets').findByPk(me.id);

    assert.match(secret.passwordHash, /^\$2/);
    assert.equal(secret.refreshToken.length, 64);
    assert(!student.cookie.includes(secret.refreshToken));
    await call(
      '/api/auth/refresh',
      {
        method: 'POST',
        cookie: student.cookie,
        origin: 'https://evil.example',
      },
      403
    );

    const rotated = await call('/api/auth/refresh', {
      method: 'POST',
      cookie: student.cookie,
    });

    await call('/api/auth/refresh', { method: 'POST', cookie: student.cookie }, 401);

    const parallel = await Promise.all(
      [1, 2].map(() =>
        fetch(base + '/api/auth/refresh', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: rotated.cookie,
          },
          body: '{}',
        })
      )
    );

    assert.deepEqual(parallel.map((r) => r.status).sort(), [200, 401]);

    const winner = parallel.find((r) => r.status === 200);
    const winningCookie = winner.headers.getSetCookie()[0].split(';')[0];
    const winningAccess = (await winner.json()).accessToken;

    await call('/api/auth/logout', { method: 'POST', cookie: winningCookie }, 204);
    await call('/api/auth/me', { token: winningAccess }, 401);
    await call('/api/auth/refresh', { method: 'POST', cookie: winningCookie }, 401);
    await call('/api/auth/me', { token: 'forged.token.here' }, 401);

    const expired = jwt.sign({ type: 'access', ver: 0 }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      issuer: 'lumio',
      audience: 'lumio-api',
      subject: String(me.id),
      expiresIn: -1,
    });

    await call('/api/auth/me', { token: expired }, 401);
    await db.User.update({ isActive: false }, { where: { id: tutor.data.user.id } });
    await call('/api/auth/me', { token: tutorToken }, 401);

    const signedIn = await call('/api/auth/login', {
      method: 'POST',
      body: { email: `${prefix}-STUDENT@example.com`, password: 'password123' },
    });

    assert.equal(signedIn.data.user.id, me.id);
    await call('/api/auth/me', { token: signedIn.data.accessToken });

    const signedAgain = await call('/api/auth/login', {
      method: 'POST',
      body: { email: me.email, password: 'password123' },
    });

    await call('/api/auth/me', { token: signedIn.data.accessToken }, 401);
    await call('/api/auth/refresh', { method: 'POST', cookie: signedIn.cookie }, 401);
    await call('/api/auth/me', { token: signedAgain.data.accessToken });
    await call(
      '/api/profile',
      {
        method: 'PATCH',
        token: signedAgain.data.accessToken,
        body: { locale: 'by' },
      },
      400
    );

    const tooLong = await call(
      '/api/auth/register',
      {
        method: 'POST',
        body: {
          name: 'Long',
          email: 'long@example.com',
          role: 'student',
          password: 'a'.repeat(73),
        },
      },
      400
    );

    assert(tooLong.data.error);
    // OAuth uses real URL generation/state validation; provider exchange is mocked.
    const start = await call('/api/auth/google?role=parent', {}, 302);
    const oauth = jwt.decode(start.cookie.split('=')[1]);

    assert.equal(
      new URL(start.response.headers.get('location')).searchParams.get('code_challenge_method'),
      'S256'
    );
    google.exchange = async () => ({
      sub: prefix,
      email: `${prefix}-google@example.com`,
      email_verified: true,
      name: 'Google Parent',
      nonce: oauth.nonce,
    });
    await call('/api/auth/google/callback?state=invalid&code=test', { cookie: start.cookie }, 400);

    const googleLogin = await call(`/api/auth/google/callback?state=${oauth.state}&code=test`, {
      cookie: start.cookie,
    });

    userIds.push(googleLogin.data.user.id);
    assert.equal(googleLogin.data.user.role, 'parent');

    const again = await call('/api/auth/google', {}, 302);
    const againClaims = jwt.decode(again.cookie.split('=')[1]);

    google.exchange = async () => ({
      sub: prefix,
      email: `${prefix}-google@example.com`,
      email_verified: true,
      nonce: againClaims.nonce,
    });
    assert.equal(
      (
        await call(`/api/auth/google/callback?state=${againClaims.state}&code=test`, {
          cookie: again.cookie,
        })
      ).data.user.id,
      googleLogin.data.user.id
    );
    google.exchange = async () => ({
      sub: 'other',
      email: me.email,
      email_verified: true,
      nonce: againClaims.nonce,
    });
    await call(
      `/api/auth/google/callback?state=${againClaims.state}&code=test`,
      { cookie: again.cookie },
      409
    );
    google.exchange = async () => ({
      sub: 'other',
      email: 'bad@example.com',
      email_verified: true,
      nonce: 'wrong',
    });
    await call(
      `/api/auth/google/callback?state=${againClaims.state}&code=test`,
      { cookie: again.cookie },
      401
    );
    delete process.env.GOOGLE_CLIENT_SECRET;
    await call('/api/auth/google', {}, 503);

    let limited = false;

    for (let i = 0; i < 35; i++) {
      const response = await fetch(base + '/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });

      await response.text();

      if (response.status === 429) {
        limited = true;
        break;
      }
    }

    assert(limited, 'Authentication attempts are rate limited');
  } finally {
    google.exchange = exchange;
    await db.Material.destroy({ where: { id: materials } });
    await db.User.destroy({ where: { id: userIds } });
    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
  }
});
