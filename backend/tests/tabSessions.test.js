'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'tabs-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'tabs-refresh-secret-at-least-32-characters';

process.env.GOOGLE_CLIENT_ID = 'tabs-client';

process.env.GOOGLE_CLIENT_SECRET = 'tabs-google-test-secret';

process.env.GOOGLE_CALLBACK_URL = 'http://localhost:5000/api/auth/google/callback';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { createServer } = require('node:http');
const db = require('../models');
const app = require('../app');
const google = require('../services/google');
const { attach } = require('../realtime');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test(
  'Different accounts in shared browser tabs keep independent refresh, logout, MFA and Google cookies',
  { timeout: 150000 },
  async (t) => {
    assert.match(process.env.DATABASE_URL || '', /test|stage/);

    const server = createServer(app);
    const realtime = attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    const base = `http://127.0.0.1:${server.address().port}`;
    const prefix = `tabs-${Date.now()}`;
    const jar = new Map();
    const identities = new Map();
    const exchange = google.exchange;
    let browser;
    let vite;

    google.exchange = async (code) => {
      const identity = identities.get(code);

      assert(identity, 'Unknown simulated provider code');

      return identity;
    };

    function absorb(response) {
      for (const cookie of response.headers.getSetCookie()) {
        const first = cookie.split(';')[0];
        const index = first.indexOf('=');
        const name = first.slice(0, index);
        const value = first.slice(index + 1);

        if (value) jar.set(name, value);
        else jar.delete(name);
      }
    }

    async function call(
      path,
      tab,
      { method = 'POST', body = {}, status = 200, token, cookie } = {}
    ) {
      const response = await fetch(base + '/api/auth' + path, {
        method,
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          ...(tab ? { 'X-Lumio-Tab': tab } : {}),
          Cookie: cookie ?? [...jar].map(([key, value]) => `${key}=${value}`).join('; '),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: method === 'GET' ? undefined : JSON.stringify(body),
      });

      absorb(response);

      const data = [204, 302].includes(response.status) ? null : await response.json();

      assert.equal(response.status, status, `${path}: ${JSON.stringify(data)}`);

      return { data, response };
    }

    async function register(tab, role, name) {
      return (
        await call('/register', tab, {
          body: {
            role,
            name,
            ...(role === 'tutor' ? { city: 'Минск', subjectIds: [1] } : {}),
            email: `${prefix}-${name}@example.com`,
            password: 'password123',
          },
          status: role === 'tutor' ? 202 : 201,
        })
      ).data;
    }

    try {
      const a = randomUUID();
      const b = randomUUID();
      const teacher = randomUUID();
      const sa = await register(a, 'student', 'Alice');
      const sb = await register(b, 'parent', 'Bob');

      assert.notEqual(sa.user.id, sb.user.id);
      assert(jar.has(`lumio_refresh_${a}`));
      assert(jar.has(`lumio_refresh_${b}`));
      assert(!jar.has('lumio_refresh'));
      assert.equal(
        (await call('/me', undefined, { method: 'GET', token: sa.accessToken })).data.id,
        sa.user.id
      );

      const ra = await call('/refresh', a);
      const rb = await call('/refresh', b);

      assert.equal(ra.data.user.id, sa.user.id);
      assert.equal(rb.data.user.id, sb.user.id);
      await call('/refresh', randomUUID(), { status: 401 });
      await call('/refresh', 'bad-id', { status: 400 });
      await call('/logout', b, { status: 204 });
      assert(!jar.has(`lumio_refresh_${b}`));
      assert(jar.has(`lumio_refresh_${a}`));
      await call('/me', undefined, {
        method: 'GET',
        token: rb.data.accessToken,
        status: 401,
      });
      assert.equal((await call('/refresh', a)).data.user.id, sa.user.id);

      const challenge = await register(teacher, 'tutor', 'Teacher');

      assert(challenge.mfaRequired);
      assert(jar.has(`lumio_refresh_${a}`));

      const setup = (
        await call('/mfa/setup', teacher, {
          body: { challengeToken: challenge.challengeToken },
        })
      ).data;
      const OTPAuth = require('otpauth');

      await call('/mfa/verify', teacher, {
        body: {
          challengeToken: challenge.challengeToken,
          code: new OTPAuth.TOTP({
            secret: OTPAuth.Secret.fromBase32(setup.secret),
            digits: 6,
            period: 30,
          }).generate(),
        },
      });
      assert(jar.has(`lumio_refresh_${teacher}`));
      assert.equal((await call('/refresh', a)).data.user.id, sa.user.id);

      const g1 = randomUUID();
      const g2 = randomUUID();

      async function begin(tab, code) {
        const result = await call(`/google?flow=browser&role=parent&tabId=${tab}`, undefined, {
          method: 'GET',
          status: 302,
        });
        const state = new URL(result.response.headers.get('location')).searchParams.get('state');
        const claims = jwt.decode(jar.get(`lumio_oauth_${tab}`));

        identities.set(code, {
          sub: `${prefix}-${code}`,
          email: `${prefix}-${code}@example.com`,
          name: code,
          nonce: claims.nonce,
          email_verified: true,
        });

        return state;
      }

      const state1 = await begin(g1, 'google1');
      const state2 = await begin(g2, 'google2');
      const c1 = await call(`/google/callback?state=${state1}&code=google1`, undefined, {
        method: 'GET',
        status: 302,
      });

      await call(`/google/callback?state=${state2}&code=google2`, undefined, {
        method: 'GET',
        status: 302,
      });
      assert.equal(new URL(c1.response.headers.get('location')).hash, `#tab=${g1}`);

      const gr1 = (await call('/google/complete', g1)).data;
      const gr2 = (await call('/google/complete', g2)).data;

      assert.notEqual(gr1.user.id, gr2.user.id);
      assert.equal((await call('/refresh', g1)).data.user.id, gr1.user.id);
      assert.equal((await call('/refresh', g2)).data.user.id, gr2.user.id);
      await call('/logout', g1, { status: 204 });
      assert.equal((await call('/refresh', g2)).data.user.id, gr2.user.id);
      // A scoped request must never silently adopt a legacy shared cookie.
      const legacy = await register(undefined, 'student', 'Legacy');

      await call('/refresh', randomUUID(), { status: 401 });
      assert.equal((await call('/refresh', undefined)).data.user.id, legacy.user.id);

      if (process.env.TAB_BROWSER === '1') {
        const { chromium, expect } = require('../../frontend/node_modules/@playwright/test');
        const { spawn } = require('node:child_process');
        const path = require('node:path');
        const portServer = createServer();

        await new Promise((resolve) => portServer.listen(0, '127.0.0.1', resolve));

        const port = portServer.address().port;

        await new Promise((resolve) => portServer.close(resolve));

        const front = `http://127.0.0.1:${port}`;
        const canonical = `http://localhost:${port}`;

        process.env.CLIENT_URL = canonical;
        process.env.GOOGLE_CALLBACK_URL = canonical + '/api/auth/google/callback';
        vite = spawn(
          process.execPath,
          [
            path.resolve(__dirname, '../../frontend/node_modules/vite/bin/vite.js'),
            '--host',
            '127.0.0.1',
            '--port',
            String(port),
            '--strictPort',
          ],
          {
            cwd: path.resolve(__dirname, '../../frontend'),
            env: {
              ...process.env,
              DEV_API_TARGET: base,
              LUMIO_VITE_CACHE_DIR: `.cache/vite-tabs-${port}`,
            },
            stdio: 'ignore',
          }
        );

        for (let attempt = 0; ; attempt++) {
          try {
            if ((await fetch(front)).ok) break;
          } catch {}

          if (attempt > 100) throw Error('Vite did not start');

          await sleep(100);
        }

        browser = await chromium.launch({
          executablePath:
            process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
          headless: true,
        });

        const context = await browser.newContext({
          locale: 'ru-RU',
          viewport: { width: 1440, height: 1000 },
        });
        const errors = [];

        context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));

        const pa = await context.newPage();
        const pb = await context.newPage();

        async function login(page, name) {
          await page.goto(front + '/login');
          await page.getByLabel('Email', { exact: true }).fill(`${prefix}-${name}@example.com`);
          await page.getByLabel('Пароль', { exact: true }).fill('password123');
          await page.getByRole('button', { name: 'Войти', exact: true }).click();
          await expect(page).toHaveURL(/\/dashboard$/);
          await page.goto(front + '/profile');
          await expect(page.getByLabel('Имя', { exact: true })).toHaveValue(name);
        }

        await login(pa, 'Alice');

        const idA = await pa.evaluate(() => sessionStorage.getItem('lumio_tab_id'));

        await login(pb, 'Bob');

        const idB = await pb.evaluate(() => sessionStorage.getItem('lumio_tab_id'));

        assert.notEqual(idA, idB);
        await Promise.all([pa.reload(), pb.reload()]);
        await expect(pa.getByLabel('Имя', { exact: true })).toHaveValue('Alice');
        await expect(pb.getByLabel('Имя', { exact: true })).toHaveValue('Bob');
        assert.equal(await pa.evaluate(() => sessionStorage.getItem('lumio_tab_id')), idA);
        // Opening via window.open copies sessionStorage. The copied ID must be replaced, not shared.
        const popup = pa.waitForEvent('popup');

        await pa.evaluate(() => window.open('/profile', '_blank'));

        const cloned = await popup;

        await expect(
          cloned.getByRole('heading', { name: 'С возвращением', exact: true })
        ).toBeVisible();
        assert.notEqual(await cloned.evaluate(() => sessionStorage.getItem('lumio_tab_id')), idA);
        await cloned.close();

        async function logout(page) {
          await page.getByRole('button', { name: 'Выйти', exact: true }).click();
          await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Выйти', exact: true })
            .click();
          await expect(
            page.getByRole('heading', { name: 'С возвращением', exact: true })
          ).toBeVisible();
        }

        await logout(pb);
        await pa.reload();
        await expect(pa.getByLabel('Имя', { exact: true })).toHaveValue('Alice');

        const cookies = await context.cookies(front + '/api/auth/refresh');

        assert(cookies.some((cookie) => cookie.name === `lumio_refresh_${idA}` && cookie.httpOnly));
        assert(!(await pa.evaluate(() => document.cookie.includes('lumio_refresh'))));

        let googleNumber = 0;

        await context.route(
          (url) => url.pathname === '/api/auth/google',
          async (route) => {
            const response = await route.fetch({ maxRedirects: 0 });
            const state = new URL(response.headers().location).searchParams.get('state');
            const tab = state.split('.')[0];
            const saved = response.headers()['set-cookie'].split(';')[0];
            const claims = jwt.decode(saved.slice(saved.indexOf('=') + 1));
            const code = `browser-google-${++googleNumber}`;

            assert(saved.startsWith(`lumio_oauth_${tab}=`));
            identities.set(code, {
              sub: `${prefix}-${code}`,
              email: `${prefix}-${code}@example.com`,
              name: `Google ${googleNumber}`,
              nonce: claims.nonce,
              email_verified: true,
            });

            const callback = canonical + `/api/auth/google/callback?state=${state}&code=${code}`;
            const headers = { ...response.headers(), location: callback };

            delete headers['content-length'];
            await route.fulfill({ status: 302, headers, body: '' });
          }
        );

        const pg1 = await context.newPage();
        const pg2 = await context.newPage();

        await Promise.all([pg1.goto(front + '/login'), pg2.goto(front + '/login')]);

        const ids = await Promise.all(
          [pg1, pg2].map((page) => page.evaluate(() => sessionStorage.getItem('lumio_tab_id')))
        );

        await Promise.all(
          [pg1, pg2].map((page) =>
            page
              .getByRole('button', {
                name: 'Продолжить через Google',
                exact: true,
              })
              .click()
          )
        );

        for (const [index, page] of [pg1, pg2].entries()) {
          await expect(page).toHaveURL(canonical + '/dashboard');
          assert.equal(
            await page.evaluate(() => sessionStorage.getItem('lumio_tab_id')),
            ids[index]
          );
          await page.goto(canonical + '/profile');
        }

        const names = await Promise.all(
          [pg1, pg2].map(async (page) => {
            await expect(page.getByLabel('Имя', { exact: true })).toHaveValue(/^Google [12]$/);

            return page.getByLabel('Имя', { exact: true }).inputValue();
          })
        );

        assert.deepEqual([...names].sort(), ['Google 1', 'Google 2']);
        await Promise.all([pg1.reload(), pg2.reload()]);
        await expect(pg1.getByLabel('Имя', { exact: true })).toHaveValue(names[0]);
        await expect(pg2.getByLabel('Имя', { exact: true })).toHaveValue(names[1]);
        await logout(pg1);
        await pg2.reload();
        await expect(pg2.getByLabel('Имя', { exact: true })).toHaveValue(names[1]);
        await pa.reload();
        await expect(pa.getByLabel('Имя', { exact: true })).toHaveValue('Alice');
        assert.deepEqual(errors, []);
        t.diagnostic(
          'Real Chrome, one shared browser context: two password accounts, reloads, isolated logout, copied sessionStorage, concurrent Google flows and localhost/127.0.0.1 handoff verified. Provider exchange simulated.'
        );
      }
    } finally {
      if (browser) await browser.close();

      if (vite) {
        vite.kill('SIGTERM');
        await new Promise((resolve) => {
          if (vite.exitCode !== null) resolve();
          else vite.once('exit', resolve);
        });
      }

      google.exchange = exchange;
      await realtime.close();
      await db.User.destroy({
        where: { email: { [db.Sequelize.Op.like]: `${prefix}%` } },
      });
      await db.sequelize.close();
    }
  }
);
