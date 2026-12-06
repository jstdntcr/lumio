'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'stage11-access-secret-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'stage11-refresh-secret-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { createServer } = require('node:http');
const db = require('../models');
const mongo = require('../config/mongo');
const { ChatMessage } = require('../mongo');
const app = require('../app');
const { attach } = require('../realtime');
const { io } = require('socket.io-client');
const { configuration } = require('../config/rtc');

test('RTC configuration: ephemeral TURN credentials, no shared secret disclosure and validation', () => {
  const before = {
    RTC_STUN_URLS: process.env.RTC_STUN_URLS,
    RTC_TURN_URLS: process.env.RTC_TURN_URLS,
    RTC_TURN_SECRET: process.env.RTC_TURN_SECRET,
  };

  try {
    process.env.RTC_STUN_URLS = 'stun:example.com:3478';
    process.env.RTC_TURN_URLS =
      'turn:relay.example.com:3478?transport=udp,turns:relay.example.com:5349';
    process.env.RTC_TURN_SECRET = 'stage11-turn-test-secret-at-least-32-characters';

    const config = configuration(42);
    const server = config.iceServers[1];

    assert(config.turnConfigured);
    assert(server.username.endsWith(':42'));
    assert.equal(
      server.credential,
      createHmac('sha1', process.env.RTC_TURN_SECRET).update(server.username).digest('base64')
    );
    assert(!JSON.stringify(config).includes(process.env.RTC_TURN_SECRET));
    assert(config.expiresAt > Date.now() + 3500000);
    process.env.RTC_TURN_SECRET = 'bad';
    assert.throws(() => configuration(42), { status: 503 });
    process.env.RTC_TURN_URLS = 'https://bad.example';
    assert.throws(() => configuration(42), { status: 503 });
  } finally {
    for (const [key, value] of Object.entries(before))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function until(check, message, timeout = 15000) {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    if (await check()) return;

    await sleep(100);
  }

  throw Error(message);
}

test(
  'Stage 11: explicit media membership, read-only observers, live material events and real group WebRTC',
  { timeout: 180000 },
  async (t) => {
    assert.match(process.env.DATABASE_URL || '', /stage|test/);
    await mongo.connect();
    process.env.RTC_STUN_URLS = '';
    delete process.env.RTC_TURN_URLS;

    const server = createServer(app);
    const realtime = attach(server);

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

    const base = `http://127.0.0.1:${server.address().port}`;
    const users = [];
    const sockets = [];
    const lessonIds = [];
    const materialIds = [];
    let browser;
    let vite;
    let storageDirectory;

    async function account(role, name) {
      const user = await db.User.create({
        role,
        name,
        email: `stage11-${name}-${Date.now()}@example.com`,
      });

      users.push(user.id);

      return {
        user,
        session: await require('./helpers/session').loginSession(user.id),
      };
    }

    async function connect(account) {
      const socket = io(base, {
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

    const emit = (socket, event, body) => socket.timeout(5000).emitWithAck(event, body);

    async function http(path, account, method = 'GET', body, status = 200) {
      const response = await fetch(base + '/api' + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${account.session.accessToken}`,
        },
        body: method === 'GET' ? undefined : JSON.stringify(body || {}),
      });
      const data = response.status === 204 ? null : await response.json();

      assert.equal(response.status, status, JSON.stringify(data));

      return data;
    }

    try {
      const teacher = await account('tutor', 'Teacher');
      const a = await account('student', 'Alice');
      const b = await account('student', 'Bob');
      const parent = await account('parent', 'Parent');
      const outsider = await account('student', 'Outsider');
      const tutor = await db.Tutor.create({
        userId: teacher.user.id,
        name: 'Teacher',
      });

      await tutor.setSubjects([1]);

      const sa = await db.Student.create({ userId: a.user.id, name: 'Alice' });
      const sb = await db.Student.create({ userId: b.user.id, name: 'Bob' });

      await sa.setParents([parent.user.id]);
      await db.Student.create({ userId: outsider.user.id, name: 'Outsider' });

      const lesson = await db.Lesson.create({
        tutorId: tutor.id,
        subjectId: 1,
        topic: 'WebRTC group',
        scheduledAt: new Date(),
        durationMinutes: 90,
      });

      lessonIds.push(lesson.id);
      await lesson.setStudents([sa.id, sb.id]);

      const teacherSocket = await connect(teacher);
      const studentSocket = await connect(a);
      const parentSocket = await connect(parent);
      const peers = [];

      teacherSocket.on('webrtc:peer-joined', (data) => peers.push(data));

      const reader = await emit(teacherSocket, 'lesson:join', {
        lessonId: lesson.id,
        media: false,
      });

      assert(reader.ok && reader.data.canPublish && !reader.data.mediaJoined);
      await emit(studentSocket, 'lesson:join', {
        lessonId: lesson.id,
        media: false,
      });
      await sleep(80);
      assert.equal(peers.length, 0, 'Reading the page must not announce a caller');

      const offer = {
        lessonId: lesson.id,
        to: studentSocket.id,
        type: 'offer',
        data: { sdp: 'v=0\r\n' },
      };

      assert.equal((await emit(teacherSocket, 'webrtc:signal', offer)).error.status, 403);
      assert(
        (
          await emit(teacherSocket, 'lesson:join', {
            lessonId: lesson.id,
            media: true,
          })
        ).data.mediaJoined
      );
      assert.equal(
        (
          await emit(studentSocket, 'lesson:join', {
            lessonId: lesson.id,
            media: true,
          })
        ).data.peers[0].peerId,
        teacherSocket.id
      );
      assert(
        (
          await emit(teacherSocket, 'webrtc:media-state', {
            lessonId: lesson.id,
            microphone: true,
            camera: false,
            sharing: false,
          })
        ).ok
      );

      const joined = await emit(studentSocket, 'lesson:join', {
        lessonId: lesson.id,
        media: true,
      });

      assert.equal(joined.data.peers[0].media.camera, false);
      await emit(parentSocket, 'lesson:join', {
        lessonId: lesson.id,
        media: false,
      });
      assert.equal(
        (
          await emit(parentSocket, 'webrtc:media-state', {
            lessonId: lesson.id,
            microphone: true,
            camera: true,
            sharing: false,
          })
        ).error.status,
        403
      );
      assert((await emit(studentSocket, 'webrtc:leave', { lessonId: lesson.id })).ok);
      assert.equal(
        (
          await emit(studentSocket, 'webrtc:signal', {
            ...offer,
            to: teacherSocket.id,
          })
        ).error.status,
        403
      );

      let received = null;

      studentSocket.on('chat:message', (message) => {
        received = message;
      });
      await http(
        `/lessons/${lesson.id}/messages`,
        teacher,
        'POST',
        {
          text: 'Still in chat after leaving video',
          clientMessageId: 'still-chat',
        },
        201
      );
      await until(() => received, 'Chat room lost after leaving the call');

      const config = await http(`/lessons/${lesson.id}/rtc-config`, teacher);

      assert.deepEqual(config.iceServers, []);
      await http(`/lessons/${lesson.id}/rtc-config`, parent, 'GET', undefined, 403);
      await http(`/lessons/${lesson.id}/rtc-config`, outsider, 'GET', undefined, 403);

      let materialsUpdated = 0;

      parentSocket.on('lesson:materials-updated', () => materialsUpdated++);

      const material = await http(
        '/materials',
        teacher,
        'POST',
        {
          tutorId: tutor.id,
          subjectId: 1,
          title: 'Shared lesson link',
          type: 'link',
          fileUrl: 'https://example.com/lesson',
          lessonIds: [lesson.id],
        },
        201
      );

      materialIds.push(material.id);
      await until(() => materialsUpdated > 0, 'No material update to the observer');

      for (const socket of sockets) socket.disconnect();

      if (process.env.STAGE11_BROWSER === '1') {
        process.env.GROQ_API_KEY = 'stage11-test-key';

        const path = require('node:path');
        const fs = require('node:fs/promises');
        const os = require('node:os');
        const { spawn } = require('node:child_process');
        const { chromium, expect } = require('../../frontend/node_modules/@playwright/test');

        storageDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'lumio-stage11-files-'));
        process.env.UPLOAD_DIR = storageDirectory;

        const portServer = createServer();

        await new Promise((resolve) => portServer.listen(0, '127.0.0.1', resolve));

        const port = portServer.address().port;

        await new Promise((resolve) => portServer.close(resolve));
        process.env.CLIENT_URL = `http://127.0.0.1:${port}`;

        let viteLog = '';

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
              LUMIO_VITE_CACHE_DIR: `.cache/vite-rtc-${port}`,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
          }
        );
        vite.stdout.on('data', (chunk) => {
          viteLog += chunk;
        });
        vite.stderr.on('data', (chunk) => {
          viteLog += chunk;
        });
        await until(async () => {
          try {
            return (await fetch(process.env.CLIENT_URL)).ok;
          } catch {
            return false;
          }
        }, 'Vite did not start: ' + viteLog);
        browser = await chromium.launch({
          executablePath:
            process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
          headless: true,
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--autoplay-policy=no-user-gesture-required',
          ],
        });

        const errors = [];

        async function pageFor(account, options = {}) {
          const context = await browser.newContext({
            locale: 'ru-RU',
            permissions: ['camera', 'microphone'],
            viewport: { width: 1440, height: 1000 },
          });
          let current = account.session;
          let first = true;

          await context.route('**/api/auth/refresh', async (route) => {
            if (!first) current = await require('../services/auth').rotate(current.refreshToken);

            first = false;
            await route.fulfill({
              json: {
                user: current.user,
                accessToken: current.accessToken,
                expiresIn: current.expiresIn,
              },
            });
          });
          await context.addInitScript((options) => {
            const NativePeer = window.RTCPeerConnection;

            window.__testPeers = [];
            window.__testRtcErrors = [];
            window.RTCPeerConnection = class extends NativePeer {
              constructor(config) {
                super(config);
                window.__testPeers.push(this);
              }

              async setLocalDescription(...args) {
                try {
                  return await super.setLocalDescription(...args);
                } catch (error) {
                  window.__testRtcErrors.push({
                    method: 'local',
                    name: error.name,
                    message: error.message,
                  });

                  throw error;
                }
              }

              async setRemoteDescription(...args) {
                try {
                  return await super.setRemoteDescription(...args);
                } catch (error) {
                  window.__testRtcErrors.push({
                    method: 'remote',
                    name: error.name,
                    message: error.message,
                  });

                  throw error;
                }
              }

              async addIceCandidate(...args) {
                try {
                  return await super.addIceCandidate(...args);
                } catch (error) {
                  window.__testRtcErrors.push({
                    method: 'ice',
                    name: error.name,
                    message: error.message,
                  });

                  throw error;
                }
              }
            };

            const tracks = [];

            window.__testTracks = tracks;

            const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);

            navigator.mediaDevices.getUserMedia = async (constraints) => {
              const stream = await original(constraints);

              tracks.push(...stream.getTracks());

              return stream;
            };
            navigator.mediaDevices.getDisplayMedia = async () => {
              const canvas = document.createElement('canvas');

              canvas.width = 640;
              canvas.height = 360;
              canvas.getContext('2d').fillRect(0, 0, 640, 360);

              const stream = canvas.captureStream(10);

              tracks.push(...stream.getTracks());

              return stream;
            };

            if (options.defer) {
              const capture = navigator.mediaDevices.getUserMedia;

              navigator.mediaDevices.getUserMedia = (constraints) =>
                new Promise((resolve, reject) => {
                  window.__resumeCapture = () => capture(constraints).then(resolve, reject);
                });
            }

            if (options.deny)
              navigator.mediaDevices.getUserMedia = async () => {
                throw new DOMException('Denied', 'NotAllowedError');
              };
          }, options);

          const page = await context.newPage();

          page.on('pageerror', (error) => errors.push(error.message));
          page.on('console', (message) => {
            if (message.type() === 'error') t.diagnostic(message.text());
          });
          await page.goto(`${process.env.CLIENT_URL}/lessons/${lesson.id}`);
          await expect(
            page.getByRole('heading', { name: 'WebRTC group', exact: true })
          ).toBeVisible();

          return page;
        }

        const tp = await pageFor(teacher);
        const ap = await pageFor(a);
        const bp = await pageFor(b);
        const pp = await pageFor(parent);

        await expect(tp.getByRole('button', { name: 'Войти в звонок', exact: true })).toBeEnabled();
        assert.equal(
          await tp.evaluate(() => window.__testTracks.length),
          0,
          'No device capture before explicit join'
        );
        await expect(pp.getByRole('button', { name: 'Войти в звонок', exact: true })).toHaveCount(
          0
        );
        await expect(pp.getByLabel('Сообщение', { exact: true })).toHaveCount(0);
        await Promise.all(
          [tp, ap, bp].map((page) =>
            page.getByRole('button', { name: 'Войти в звонок', exact: true }).click()
          )
        );

        for (const page of [tp, ap, bp])
          await expect(page.locator('[data-peer-connection="connected"]')).toHaveCount(2, {
            timeout: 20000,
          });

        for (const page of [tp, ap, bp])
          await expect(page.locator('[data-peer-connection="connected"] video').first()).toHaveCSS(
            'opacity',
            '1'
          );

        for (const page of [tp, ap, bp])
          await expect
            .poll(() =>
              page
                .locator('[data-peer-connection="connected"] video')
                .first()
                .evaluate((video) => video.readyState >= 2 && video.currentTime > 0)
            )
            .toBe(true);

        for (const page of [tp, ap, bp])
          await expect(
            page.getByRole('button', {
              name: 'Включить звук и видео',
              exact: true,
            })
          ).toHaveCount(0);

        await expect
          .poll(() =>
            ap.evaluate(async () => {
              const reports = await Promise.all(
                window.__testPeers
                  .filter((pc) => pc.connectionState === 'connected')
                  .map((pc) => pc.getStats())
              );

              return reports.every((report) =>
                [...report.values()].some(
                  (item) =>
                    item.type === 'inbound-rtp' && item.kind === 'audio' && item.bytesReceived > 0
                )
              );
            })
          )
          .toBe(true);
        await tp.getByRole('button', { name: 'Выключить микрофон', exact: true }).click();
        await expect(
          tp.getByRole('button', { name: 'Включить микрофон', exact: true })
        ).toBeVisible();
        // Exercise real browser audio mixing and MediaRecorder. Paid external APIs are never called.
        const Recording = require('../mongo/LessonRecording');

        await tp.evaluate(() => {
          window.__recordingSourceCount = 0;

          const original = AudioContext.prototype.createMediaStreamSource;

          AudioContext.prototype.createMediaStreamSource = function (stream) {
            window.__recordingSourceCount++;

            return original.call(this, stream);
          };
        });
        await tp.getByRole('button', { name: 'Начать запись', exact: true }).click();
        await expect(
          tp.getByRole('button', {
            name: 'Завершить и обработать',
            exact: true,
          })
        ).toBeVisible();
        await expect.poll(() => tp.evaluate(() => window.__recordingSourceCount)).toBe(3);
        await expect(ap.getByText('Идёт запись аудио', { exact: true })).toBeVisible({
          timeout: 10000,
        });
        await expect(
          pp.getByRole('button', {
            name: 'Завершить и обработать',
            exact: true,
          })
        ).toHaveCount(0);
        await until(
          async () =>
            !!(await Recording.exists({
              lessonId: lesson.id,
              'chunks.0': { $exists: true },
            })),
          '45-second recording chunk was not uploaded',
          60000
        );
        await sleep(1500);
        await tp.getByRole('button', { name: 'Завершить и обработать', exact: true }).click();
        await until(
          async () =>
            !!(await Recording.exists({
              lessonId: lesson.id,
              status: 'queued',
            })),
          'Browser recording not queued'
        );

        const recorded = await Recording.findOne({ lessonId: lesson.id });

        assert.equal(recorded.chunks.length, 2);
        assert.equal(recorded.incomplete, false);

        const encoded = await require('../storage/recordings').read(recorded.chunks[0].key);

        assert.equal(encoded.subarray(0, 4).toString('hex'), '1a45dfa3');
        assert(
          await tp.evaluate(
            async (bytes) => {
              const context = new AudioContext();

              try {
                const decoded = await context.decodeAudioData(new Uint8Array(bytes).buffer);

                return (
                  decoded.duration > 0 &&
                  decoded.numberOfChannels >= 1 &&
                  decoded.getChannelData(0).some((sample) => Math.abs(sample) > 0.001)
                );
              } finally {
                await context.close();
              }
            },
            [...encoded]
          ),
          'Recorded audio must decode and contain remote audio while tutor mic is muted'
        );

        const second = await require('../storage/recordings').read(recorded.chunks[1].key);

        assert.equal(second.subarray(0, 4).toString('hex'), '1a45dfa3');
        assert(
          await tp.evaluate(
            async (bytes) => {
              const context = new AudioContext();

              try {
                return (await context.decodeAudioData(new Uint8Array(bytes).buffer)).duration > 0;
              } finally {
                await context.close();
              }
            },
            [...second]
          ),
          'Rotated chunks must decode independently'
        );
        await require('../services/recordingWorker').tick({
          transcribe: async () => ({
            segments: [
              {
                start: 0,
                end: 1,
                text: 'Мы разобрали дроби.',
                speaker: null,
                uncertain: false,
              },
            ],
            cost: 0,
          }),
          summarize: async () => ({
            summary: {
              topics: [{ text: 'Дроби', segmentIds: [0] }],
              explanations: [],
              tasks: [],
              questions: [],
              agreements: [],
              homework: [],
            },
            cost: 0,
          }),
        });
        await expect(pp.getByText('Саммари готово', { exact: true })).toBeVisible({
          timeout: 10000,
        });
        await expect(pp.getByText('Дроби', { exact: true })).toBeVisible();
        await tp.screenshot({
          path: '/tmp/lumio-stage11-assistant.png',
          fullPage: true,
        });
        await require('../services/recordingWorker').remove(
          await Recording.findOne({ lessonId: lesson.id })
        );
        await tp.getByRole('button', { name: 'Показать экран', exact: true }).click();
        await expect(ap.getByText(/Teacher · Демонстрация экрана/)).toBeVisible();
        await tp.getByRole('button', { name: 'Остановить показ экрана', exact: true }).click();
        await expect(tp.getByRole('button', { name: 'Показать экран', exact: true })).toBeVisible();

        const draft = 'Message with lost HTTP response';
        let lose = true;

        await tp.route(`**/api/lessons/${lesson.id}/messages`, async (route) => {
          if (route.request().method() === 'POST' && lose) {
            lose = false;
            await route.fetch();
            await route.abort('failed');
          } else await route.continue();
        });
        await tp.getByLabel('Сообщение', { exact: true }).fill(draft);
        await tp.getByRole('button', { name: 'Отправить', exact: true }).click();
        await expect(tp.getByRole('alert')).toBeVisible();
        await expect(ap.getByText(draft, { exact: true })).toBeVisible();
        await tp.getByRole('button', { name: 'Отправить', exact: true }).click();
        await expect(tp.getByLabel('Сообщение', { exact: true })).toHaveValue('');
        assert.equal(
          await ChatMessage.countDocuments({
            lessonId: lesson.id,
            text: draft,
          }),
          1
        );
        await expect(pp.getByText(draft, { exact: true })).toBeVisible();
        await tp.getByRole('button', { name: 'Добавить материал', exact: true }).click();

        const dialog = tp.getByRole('dialog');

        await dialog.getByLabel('Название материала', { exact: true }).fill('Live PDF');
        await dialog.getByLabel('Файл', { exact: true }).setInputFiles({
          name: 'live.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.4\n%%EOF'),
        });
        await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await expect(pp.getByRole('heading', { name: 'Live PDF', exact: true })).toBeVisible();

        const download = pp.waitForEvent('download');

        await pp.getByRole('button', { name: 'Скачать', exact: true }).click();
        assert.equal((await download).suggestedFilename(), 'live.pdf');
        await tp.screenshot({
          path: '/tmp/lumio-stage11-call.png',
          fullPage: true,
        });

        for (const socket of realtime.io.sockets.sockets.values())
          if (socket.data.user.id === teacher.user.id) socket.disconnect(true);

        await expect(tp.locator('[data-peer-connection="connected"]')).toHaveCount(2, {
          timeout: 20000,
        });
        await expect(
          tp.getByRole('button', { name: 'Выйти из звонка', exact: true })
        ).toBeVisible();
        await bp.getByRole('button', { name: 'Выйти из звонка', exact: true }).click();
        await expect(ap.locator('[data-peer-connection="connected"]')).toHaveCount(1);
        assert(
          await bp.evaluate(() =>
            window.__testTracks.every((track) => track.readyState === 'ended')
          )
        );
        await bp.getByLabel('Сообщение', { exact: true }).fill('Still here');
        await bp.getByLabel('Сообщение', { exact: true }).press('Enter');
        await expect(ap.getByText('Still here', { exact: true })).toBeVisible();
        await expect(tp.getByRole('button', { name: 'Начать запись', exact: true })).toBeEnabled({
          timeout: 10000,
        });
        await tp.getByRole('button', { name: 'Начать запись', exact: true }).click();
        await expect(
          tp.getByRole('button', {
            name: 'Завершить и обработать',
            exact: true,
          })
        ).toBeVisible();
        await tp.getByRole('link', { name: 'Все занятия', exact: true }).click();
        await expect(tp.getByRole('heading', { name: 'Занятия', exact: true })).toBeVisible();
        assert(
          await tp.evaluate(() =>
            window.__testTracks.every((track) => track.readyState === 'ended')
          )
        );
        await until(
          async () =>
            !!(await Recording.exists({
              lessonId: lesson.id,
              status: 'queued',
              incomplete: true,
            })),
          'Route cleanup must finalize recording as incomplete'
        );
        await require('../services/recordingWorker').remove(
          await Recording.findOne({ lessonId: lesson.id })
        );
        await lesson.removeStudent(sa.id);
        await http(
          `/lessons/${lesson.id}/messages`,
          teacher,
          'POST',
          { text: 'Access recheck trigger', clientMessageId: 'revoke-check' },
          201
        );
        await expect(ap.getByText(/Доступ к занятию изменился/)).toBeVisible();
        assert(
          await ap.evaluate(() =>
            window.__testTracks.every((track) => track.readyState === 'ended')
          )
        );
        await lesson.addStudent(sa.id);
        await ap.getByRole('link', { name: 'Все занятия', exact: true }).click();
        await expect(ap.getByRole('heading', { name: 'Занятия', exact: true })).toBeVisible();
        assert(
          await ap.evaluate(() =>
            window.__testTracks.every((track) => track.readyState === 'ended')
          )
        );

        const pending = await pageFor(b, { defer: true });

        await expect(
          pending.getByRole('button', { name: 'Войти в звонок', exact: true })
        ).toBeEnabled();
        await pending.getByRole('button', { name: 'Войти в звонок', exact: true }).click();
        await expect(
          pending.getByRole('button', {
            name: 'Отменить подключение',
            exact: true,
          })
        ).toBeVisible();
        await pending.getByRole('link', { name: 'Все занятия', exact: true }).click();
        await expect(pending.getByRole('heading', { name: 'Занятия', exact: true })).toBeVisible();
        await pending.evaluate(() => window.__resumeCapture());
        await expect
          .poll(() =>
            pending.evaluate(
              () =>
                window.__testTracks.length === 2 &&
                window.__testTracks.every((track) => track.readyState === 'ended')
            )
          )
          .toBe(true);

        const denied = await pageFor(b, { deny: true });

        await expect(
          denied.getByRole('button', { name: 'Войти в звонок', exact: true })
        ).toBeEnabled();
        await denied.getByRole('button', { name: 'Войти в звонок', exact: true }).click();
        await expect(denied.getByText(/Нет разрешения на камеру или микрофон/)).toBeVisible();
        await denied.getByRole('checkbox', { name: 'Микрофон', exact: true }).uncheck();
        await denied.getByRole('checkbox', { name: 'Камера', exact: true }).uncheck();
        await denied.getByRole('button', { name: 'Войти в звонок', exact: true }).click();
        await expect(
          denied.getByRole('button', { name: 'Выйти из звонка', exact: true })
        ).toBeVisible();
        await lesson.update({ status: 'done' });
        await require('../realtime/events').publish('lesson:updated', {
          lessonId: lesson.id,
          status: 'done',
        });
        await expect(denied.getByText('Звонок недоступен', { exact: true })).toBeVisible();
        await http(`/lessons/${lesson.id}/rtc-config`, teacher, 'GET', undefined, 409);
        await lesson.update({ status: 'planned' });
        await require('../realtime/events').publish('lesson:updated', {
          lessonId: lesson.id,
          status: 'planned',
        });
        await expect(
          denied.getByRole('button', { name: 'Войти в звонок', exact: true })
        ).toBeEnabled();
        await http(`/lessons/${lesson.id}/rtc-config`, teacher);
        assert.deepEqual(errors, []);
        t.diagnostic(
          'Real Chrome: three participants exchanged video/audio, screen track replaced, lost chat response deduplicated, observer downloaded live upload, reconnect and device cleanup verified. Display picker and physical devices were simulated.'
        );
      } else t.diagnostic('Set STAGE11_BROWSER=1 to also run real Chrome/WebRTC integration.');
    } catch (error) {
      if (browser)
        for (const context of browser.contexts())
          for (const page of context.pages())
            try {
              t.diagnostic(
                JSON.stringify(
                  await page.evaluate(() => ({
                    url: location.pathname,
                    rtcErrors: window.__testRtcErrors || [],
                    alerts: [...document.querySelectorAll('[role=alert]')].map(
                      (node) => node.textContent
                    ),
                    tracks: (window.__testTracks || []).map((track) => ({
                      kind: track.kind,
                      state: track.readyState,
                    })),
                    peers: (window.__testPeers || []).map((pc) => ({
                      connection: pc.connectionState,
                      signaling: pc.signalingState,
                      local: pc.localDescription?.type,
                      remote: pc.remoteDescription?.type,
                    })),
                  }))
                )
              );
            } catch {}

      throw error;
    } finally {
      if (browser) await browser.close();

      if (vite) {
        vite.kill('SIGTERM');
        await new Promise((resolve) => {
          if (vite.exitCode !== null) resolve();
          else vite.once('exit', resolve);
        });
      }

      sockets.forEach((socket) => socket.disconnect());
      await realtime.close();
      await require('../mongo/LessonRecording').deleteMany({
        lessonId: lessonIds,
      });
      await ChatMessage.deleteMany({ lessonId: lessonIds });
      await db.Material.destroy({
        where: {
          tutorId: {
            [db.Sequelize.Op.in]: (
              await db.Tutor.findAll({
                where: { userId: users },
                attributes: ['id'],
              })
            ).map((t) => t.id),
          },
        },
      });
      await db.Lesson.destroy({ where: { id: lessonIds } });
      await db.User.destroy({ where: { id: users } });
      await mongo.close();
      await db.sequelize.close();

      if (storageDirectory)
        await require('node:fs/promises').rm(storageDirectory, {
          recursive: true,
          force: true,
        });
    }
  }
);
