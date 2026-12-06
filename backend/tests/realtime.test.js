'use strict';

process.env.NODE_ENV = 'test';

process.env.JWT_SECRET = 'test-access-secret-with-at-least-32-characters';

process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-with-at-least-32-characters';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { io: client } = require('socket.io-client');
const jwt = require('jsonwebtoken');
const db = require('../models');
const mongo = require('../config/mongo');
const { ChatMessage } = require('../mongo');
const auth = require('../services/auth');
const app = require('../app');
const { attach } = require('../realtime');

function event(socket, name, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`No ${name}`));
    }, 4000);
    const handler = (data) => {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(name, handler);
        resolve(data);
      }
    };

    socket.on(name, handler);
  });
}

test('Socket.IO group rooms, persisted chat, notifications and targeted WebRTC', async () => {
  assert.match(process.env.DATABASE_URL || '', /test|stage01/);
  assert.match(process.env.MONGO_URI || '', /test|stage03/);
  await mongo.connect();

  const server = createServer(app);
  const realtime = attach(server);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  const url = `http://127.0.0.1:${server.address().port}`;
  const sockets = [];
  const users = [];
  const lessons = [];

  async function account(role, name) {
    const user = await db.User.create({
      email: `ws-${name}-${Date.now()}@example.com`,
      role,
      name,
    });

    users.push(user);

    return {
      user,
      session: await require('./helpers/session').loginSession(user.id),
    };
  }

  async function connect(token, extra = {}, fail = false) {
    const socket = client(url, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
      timeout: 2000,
      ...extra,
    });

    sockets.push(socket);
    await new Promise((resolve, reject) => {
      socket.once('connect', () => (fail ? reject(Error('Unexpected connection')) : resolve()));
      socket.once('connect_error', (e) => (fail ? resolve() : reject(e)));
    });

    return socket;
  }

  const emit = (socket, name, data) => socket.timeout(4000).emitWithAck(name, data);

  async function http(path, method, token, body, status = 200) {
    const r = await fetch(url + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    });
    const result = await r.json();

    assert.equal(r.status, status, JSON.stringify(result));

    return result;
  }

  try {
    const teacher = await account('tutor', 'teacher');
    const a = await account('student', 'a');
    const b = await account('student', 'b');
    const outsider = await account('student', 'outsider');
    const parent = await account('parent', 'parent');
    const admin = await account('admin', 'admin');
    const tutor = await db.Tutor.create({
      userId: teacher.user.id,
      name: 'Realtime Tutor',
    });

    await tutor.setSubjects([1]);

    const sa = await db.Student.create({ userId: a.user.id, name: 'A' });
    const sb = await db.Student.create({ userId: b.user.id, name: 'B' });

    await db.Student.create({ userId: outsider.user.id, name: 'Outsider' });
    await sa.setParents([parent.user.id]);

    const lesson = await db.Lesson.create({
      tutorId: tutor.id,
      subjectId: 1,
      topic: 'Realtime group',
      scheduledAt: new Date(),
    });

    lessons.push(lesson.id);
    await lesson.setStudents([sa.id, sb.id]);

    const otherLesson = await db.Lesson.create({
      tutorId: tutor.id,
      subjectId: 1,
      topic: 'Other room',
      scheduledAt: new Date(),
    });

    lessons.push(otherLesson.id);
    await otherLesson.setStudents([sa.id]);
    await connect('forged', {}, true);
    await connect(undefined, {}, true);

    const expired = jwt.sign({ type: 'access', ver: 0 }, process.env.JWT_SECRET, {
      subject: String(a.user.id),
      issuer: 'lumio',
      audience: 'lumio-api',
      expiresIn: -1,
    });

    await connect(expired, {}, true);
    await connect(
      a.session.accessToken,
      { extraHeaders: { Origin: 'https://evil.example' } },
      true
    );

    const t = await connect(teacher.session.accessToken);
    const ca = await connect(a.session.accessToken);
    const cb = await connect(b.session.accessToken);
    const out = await connect(outsider.session.accessToken);
    const p = await connect(parent.session.accessToken);
    const ad = await connect(admin.session.accessToken);
    const outsideMessages = [];
    const outsideBookings = [];

    out.on('chat:message', (m) => outsideMessages.push(m));
    out.on('booking:requested', (m) => outsideBookings.push(m));
    out.on('booking:updated', (m) => outsideBookings.push(m));

    const joinedT = await emit(t, 'lesson:join', { lessonId: lesson.id });

    assert(joinedT.ok);
    assert.equal(joinedT.data.peers.length, 0);

    const peerJoined = event(t, 'webrtc:peer-joined');
    const joinedA = await emit(ca, 'lesson:join', { lessonId: lesson.id });

    assert.equal(joinedA.data.peers[0].peerId, t.id);
    assert.equal((await peerJoined).userId, a.user.id);
    assert((await emit(cb, 'lesson:join', { lessonId: lesson.id })).ok);
    assert.equal((await emit(t, 'lesson:join', { lessonId: lesson.id })).data.peers.length, 2);
    assert.equal((await emit(p, 'lesson:join', { lessonId: lesson.id })).data.canPublish, false);
    assert.equal((await emit(ad, 'lesson:join', { lessonId: lesson.id })).data.canPublish, false);
    assert.equal((await emit(out, 'lesson:join', { lessonId: lesson.id })).error.status, 403);
    assert.equal(
      (await emit(out, 'chat:send', { lessonId: lesson.id, text: 'Intrusion' })).error.status,
      403
    );
    assert.equal(
      (
        await emit(p, 'chat:send', {
          lessonId: lesson.id,
          text: 'Parent impersonation',
        })
      ).error.status,
      403
    );
    assert.equal(
      (await emit(ca, 'chat:send', { lessonId: lesson.id, text: ' ' })).error.status,
      400
    );

    const gotT = event(t, 'chat:message');
    const gotB = event(cb, 'chat:message');
    const gotP = event(p, 'chat:message');
    const sent = await emit(ca, 'chat:send', {
      lessonId: lesson.id,
      text: 'Hello group',
      senderId: teacher.user.id,
      clientMessageId: 'retry-1',
    });

    assert(sent.ok);
    assert.equal(sent.data.senderId, a.user.id);
    assert.equal(sent.data.senderRole, 'student');

    const received = await Promise.all([gotT, gotB, gotP]);

    assert(received.every((m) => m._id === sent.data._id));

    const repeated = await emit(ca, 'chat:send', {
      lessonId: lesson.id,
      text: 'Hello group',
      clientMessageId: 'retry-1',
    });

    assert.equal(repeated.data._id, sent.data._id);
    assert.equal(await ChatMessage.countDocuments({ lessonId: lesson.id }), 1);
    assert.equal(
      (
        await emit(ca, 'chat:send', {
          lessonId: lesson.id,
          text: 'Changed',
          clientMessageId: 'retry-1',
        })
      ).error.status,
      409
    );

    const readEvent = event(t, 'chat:read');

    assert(
      (
        await emit(cb, 'chat:read', {
          lessonId: lesson.id,
          messageId: sent.data._id,
          userId: a.user.id,
        })
      ).ok
    );
    assert.equal((await readEvent).userId, b.user.id);

    const viaHttp = event(t, 'chat:message', (m) => m.text === 'HTTP message');

    await http(
      `/api/lessons/${lesson.id}/messages`,
      'POST',
      b.session.accessToken,
      { text: 'HTTP message' },
      201
    );
    await viaHttp;

    const receivedSignals = [];

    cb.on('webrtc:signal', (s) => receivedSignals.push(s));

    const sdp = 'v=0\r\no=test\r\n';
    const offer = event(t, 'webrtc:signal');

    assert(
      (
        await emit(ca, 'webrtc:signal', {
          lessonId: lesson.id,
          to: t.id,
          from: out.id,
          type: 'offer',
          data: { sdp },
        })
      ).ok
    );

    const gotOffer = await offer;

    assert.equal(gotOffer.from, ca.id);
    assert.equal(gotOffer.data.sdp, sdp);

    const answer = event(ca, 'webrtc:signal');

    assert(
      (
        await emit(t, 'webrtc:signal', {
          lessonId: lesson.id,
          to: ca.id,
          type: 'answer',
          data: { sdp },
        })
      ).ok
    );
    await answer;

    const ice = event(cb, 'webrtc:signal');

    assert(
      (
        await emit(t, 'webrtc:signal', {
          lessonId: lesson.id,
          to: cb.id,
          type: 'ice-candidate',
          data: { candidate: 'candidate:1', sdpMid: '0', sdpMLineIndex: 0 },
        })
      ).ok
    );
    await ice;
    assert.equal(receivedSignals.length, 1, 'Signals go only to the target peer');
    assert.equal(
      (
        await emit(ca, 'webrtc:signal', {
          lessonId: lesson.id,
          to: out.id,
          type: 'offer',
          data: { sdp },
        })
      ).error.status,
      403
    );
    assert.equal(
      (
        await emit(p, 'webrtc:signal', {
          lessonId: lesson.id,
          to: t.id,
          type: 'offer',
          data: { sdp },
        })
      ).error.status,
      403
    );
    assert.equal(
      (
        await emit(ca, 'webrtc:signal', {
          lessonId: lesson.id,
          to: t.id,
          type: 'offer',
          data: { sdp: 1 },
        })
      ).error.status,
      400
    );
    assert((await emit(ca, 'lesson:join', { lessonId: otherLesson.id })).ok);
    assert.equal(
      (
        await emit(ca, 'webrtc:signal', {
          lessonId: otherLesson.id,
          to: cb.id,
          type: 'offer',
          data: { sdp },
        })
      ).error.status,
      403
    );

    const left = event(t, 'webrtc:peer-left', (data) => data.peerId === cb.id);

    assert((await emit(cb, 'lesson:leave', { lessonId: lesson.id })).ok);
    await left;
    assert.equal(
      (
        await emit(cb, 'webrtc:signal', {
          lessonId: lesson.id,
          to: t.id,
          type: 'answer',
          data: { sdp },
        })
      ).error.status,
      403
    );
    assert((await emit(cb, 'lesson:join', { lessonId: lesson.id })).ok);
    // HTTP booking commits produce private notifications; retries do not notify twice.
    const requested = event(t, 'booking:requested');
    const booking = await http(
      '/api/bookings',
      'POST',
      a.session.accessToken,
      { tutorId: tutor.id, studentId: sa.id, subjectId: 1 },
      201
    );

    assert.equal((await requested).bookingId, booking.id);

    const updates = [];

    ca.on('booking:updated', (data) => updates.push(data));

    const updated = event(ca, 'booking:updated');

    await http(`/api/bookings/${booking.id}/status`, 'PATCH', teacher.session.accessToken, {
      status: 'accepted',
      lessonId: lesson.id,
    });
    assert.equal((await updated).lessonId, lesson.id);
    await http(`/api/bookings/${booking.id}/status`, 'PATCH', teacher.session.accessToken, {
      status: 'accepted',
      lessonId: lesson.id,
    });
    assert.equal(updates.length, 1);
    assert.deepEqual(outsideMessages, []);
    assert.deepEqual(outsideBookings, []);
    // A stale room membership cannot receive any subsequent private payload.
    const removedMessages = [];

    cb.on('chat:message', (m) => removedMessages.push(m));
    await lesson.removeStudent(sb.id);

    const stillReceives = event(t, 'chat:message', (m) => m.text === 'After removal');

    assert(
      (
        await emit(ca, 'chat:send', {
          lessonId: lesson.id,
          text: 'After removal',
        })
      ).ok
    );
    await stillReceives;
    assert.deepEqual(removedMessages, []);
    assert.equal((await emit(cb, 'lesson:join', { lessonId: lesson.id })).error.status, 403);
    // Reconnect restores history via HTTP, never unauthorized recovered rooms.
    ca.disconnect();

    const reconnect = await connect(a.session.accessToken, {
      transports: ['polling'],
    });

    assert.equal(
      (
        await emit(reconnect, 'chat:send', {
          lessonId: lesson.id,
          text: 'Without rejoin',
        })
      ).error.status,
      403
    );
    assert((await emit(reconnect, 'lesson:join', { lessonId: lesson.id })).ok);

    const history = await http(`/api/lessons/${lesson.id}/messages`, 'GET', a.session.accessToken);

    assert.equal(history.items.length, 3);
    // Expired/revoked sessions are rechecked on traffic, including recipients.
    const revoked = event(reconnect, 'disconnect');

    await auth.revoke(a.session.refreshToken);
    reconnect.emit('chat:send', { lessonId: lesson.id, text: 'After logout' });
    await revoked;
    assert.equal(await ChatMessage.countDocuments({ lessonId: lesson.id }), 3);

    const tSignals = [];

    t.on('webrtc:signal', (s) => tSignals.push(s));
    await lesson.update({ status: 'cancelled' });
    assert.equal(
      (
        await emit(t, 'webrtc:signal', {
          lessonId: lesson.id,
          to: cb.id,
          type: 'offer',
          data: { sdp },
        })
      ).error.status,
      409
    );
    assert(
      (
        await emit(t, 'chat:send', {
          lessonId: lesson.id,
          text: 'Chat remains available',
        })
      ).ok
    );
    assert.deepEqual(tSignals, []);
    // Idle access tokens are disconnected at their expiry, without incoming events.
    const short = jwt.sign(
      {
        type: 'access',
        ver: (await db.User.scope('withSecrets').findByPk(b.user.id)).tokenVersion,
      },
      process.env.JWT_SECRET,
      {
        subject: String(b.user.id),
        issuer: 'lumio',
        audience: 'lumio-api',
        expiresIn: 2,
      }
    );
    const idle = await connect(short);

    await event(idle, 'disconnect');
    // A sender without MongoDB never broadcasts an unsaved message.
    await mongo.close();
    assert.equal(
      (
        await emit(t, 'chat:send', {
          lessonId: lesson.id,
          text: 'Unavailable storage',
        })
      ).error.status,
      503
    );
    await mongo.connect();
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    await realtime.close();

    if (mongo.connection.readyState !== 1) await mongo.connect();

    await ChatMessage.deleteMany({ lessonId: { $in: lessons } });
    await db.User.destroy({ where: { id: users.map((u) => u.id) } });
    await mongo.close();
    await db.sequelize.close();
  }
});
