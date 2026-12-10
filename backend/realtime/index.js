'use strict';

const { Server } = require('socket.io');
const { authenticateToken, fail } = require('../services/auth');
const { lessonAccess } = require('../services/lessonAccess');
const { Tutor, Student } = require('../models');
const messages = require('../services/messages');
const v = require('./validation');
const events = require('./events');
const { isAllowedOrigin } = require('../config/origins');
const room = (id) => `lesson_${id}`;
const peer = (socket, lessonId) => ({
  peerId: socket.id,
  userId: socket.data.user.id,
  role: socket.data.user.role,
  name: socket.data.user.name || socket.data.user.role,
  media: socket.data.mediaState.get(lessonId) || {
    microphone: false,
    camera: false,
    sharing: false,
  },
});

exports.attach = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
      credentials: true,
    },
    // CORS alone does not protect a direct WebSocket upgrade.
    allowRequest: (req, callback) =>
      callback(null, !req.headers.origin || isAllowedOrigin(req.headers.origin)),
    maxHttpBufferSize: 128 * 1024,
    serveClient: false,
  });
  let closing = false;
  const tasks = new Set();
  const track = (promise) => {
    tasks.add(promise);
    void promise.finally(() => tasks.delete(promise)).catch(() => {});

    return promise;
  };
  const safe = (error) => ({
    ok: false,
    error: {
      status: error.status || 503,
      message:
        error.status && error.status < 500 ? error.message : 'Realtime operation unavailable',
    },
  });

  async function session(socket) {
    if (!socket.connected) throw fail('Socket disconnected');

    try {
      const { user } = await authenticateToken(socket.data.token);

      socket.data.user = user;

      return user;
    } catch (e) {
      if (e.status === 401) socket.disconnect(true);

      throw e;
    }
  }

  async function allowed(socket, lessonId, write = false, media = false) {
    const user = await session(socket);

    if (!socket.data.lessons.has(lessonId)) throw fail('Join the lesson first', 403);

    if (media && !socket.data.mediaLessons.has(lessonId)) throw fail('Join the call first', 403);

    try {
      const lesson = await lessonAccess(user, lessonId, write);

      if (media && lesson.status !== 'planned') throw fail('Lesson is not planned', 409);
    } catch (e) {
      // A read-only observer failing a write check must not lose its read room.
      if (e.status !== 409 && (!write || !['parent', 'admin'].includes(user.role))) {
        const removed = socket.data.lessons.delete(lessonId);
        const published = socket.data.mediaLessons.delete(lessonId);

        await socket.leave(room(lessonId));

        if (removed) {
          socket.emit('lesson:access-revoked', { lessonId });

          if (published)
            await deliver(
              lessonId,
              'webrtc:peer-left',
              { lessonId, peerId: socket.id },
              socket.id,
              true
            );
        }
      }

      throw e;
    }

    return user;
  }

  async function deliver(lessonId, type, data, exclude, mediaOnly = false, recipient) {
    const targets = [...(io.sockets.adapter.rooms.get(room(lessonId)) || [])];

    await Promise.all(
      targets.map(async (id) => {
        if (id === exclude) return;

        const socket = io.sockets.sockets.get(id);

        if (!socket || (mediaOnly && !socket.data.mediaLessons.has(lessonId))) return;

        try {
          const user = await allowed(socket, lessonId, false, mediaOnly);

          if (mediaOnly && !['tutor', 'student'].includes(user.role)) return;
          if (recipient && !recipient(user)) return;

          if (socket.connected && socket.data.lessons.has(lessonId)) socket.emit(type, data);
        } catch {
          /* Revoked or inaccessible recipients receive no payload. */
        }
      })
    );
  }

  async function notify(type, data) {
    const profile =
      type === 'booking:requested'
        ? await Tutor.findByPk(data.tutorId)
        : await Student.findByPk(data.studentId);

    if (!profile) return;

    const ids = [...(io.sockets.adapter.rooms.get(`user_${profile.userId}`) || [])];

    await Promise.all(
      ids.map(async (id) => {
        const socket = io.sockets.sockets.get(id);

        if (!socket) return;

        try {
          const user = await session(socket);

          if (user.id === profile.userId && socket.connected) socket.emit(type, data);
        } catch {
          /* Best effort notification after persistence. */
        }
      })
    );
  }

  const unsubscribe = [
    events.subscribe('user:access-revoked', (data) => {
      for (const socket of io.sockets.sockets.values())
        if (socket.data.user.id === data.userId) socket.disconnect(true);
    }),
    ...['chat:message', 'chat:updated', 'chat:read', 'chat:deleted'].map((type) =>
      events.subscribe(type, (data) => track(deliver(data.lessonId, type, data)))
    ),
    ...['lesson:updated', 'lesson:materials-updated'].map((type) =>
      events.subscribe(type, (data) => track(deliver(data.lessonId, type, data)))
    ),
    ...['lesson:board-updated', 'lesson:homework-updated', 'lesson:quizzes-updated'].map((type) =>
      events.subscribe(type, ({ lessonId, studentUserId }) =>
        track(
          deliver(
            lessonId,
            type,
            { lessonId },
            undefined,
            false,
            (user) =>
              user.role === 'tutor' ||
              (user.role === 'student' &&
                (studentUserId === undefined || studentUserId === user.id))
          )
        )
      )
    ),
    ...['booking:requested', 'booking:updated'].map((type) =>
      events.subscribe(type, (data) => track(notify(type, data)))
    ),
  ];

  io.use(async (socket, next) => {
    try {
      if (closing) throw fail('Server is shutting down', 503);

      const token = socket.handshake.auth?.token;
      const { user, claims } = await authenticateToken(token);

      socket.data = {
        token,
        user,
        expiresAt: claims.exp * 1000,
        lessons: new Set(),
        mediaLessons: new Set(),
        mediaState: new Map(),
      };
      next();
    } catch (e) {
      const error = new Error(safe(e).error.message);

      error.data = safe(e).error;
      next(error);
    }
  });
  io.on('connection', (socket) => {
    void socket.join(`user_${socket.data.user.id}`);

    const expiry = setTimeout(
      () => socket.disconnect(true),
      Math.min(Math.max(0, socket.data.expiresAt - Date.now()), 2147483647)
    );

    expiry.unref();

    let pending = 0;
    let count = 0;
    let windowStart = Date.now();
    let queue = Promise.resolve();
    const on = (type, action) =>
      socket.on(type, (payload, ack) => {
        const reply = (value) => {
          if (typeof ack === 'function') ack(value);
          else if (!value.ok) socket.emit('realtime:error', value.error);
        };

        if (Date.now() - windowStart >= 60000) {
          count = 0;
          windowStart = Date.now();
        }

        if (closing || ++count > 300 || pending >= 20)
          return reply(safe(fail('Too many realtime events', 429)));

        pending++;

        const task = queue.then(async () => {
          try {
            await session(socket);

            const data = await action(v.payload(payload));

            reply({ ok: true, data });
          } catch (e) {
            reply(safe(e));
          } finally {
            pending--;
          }
        });

        queue = task.catch(() => {});
        track(task);
      });

    on('lesson:join', async (payload) => {
      const lessonId = v.lessonId(payload);
      const lesson = await lessonAccess(socket.data.user, lessonId);

      if (socket.data.lessons.size >= 10 && !socket.data.lessons.has(lessonId))
        throw fail('Too many lesson rooms', 429);

      if (payload.media !== undefined && typeof payload.media !== 'boolean')
        throw fail('Invalid media flag', 400);

      const joined = socket.data.mediaLessons.has(lessonId);

      socket.data.lessons.add(lessonId);
      await socket.join(room(lessonId));

      const canPublish =
        lesson.status === 'planned' && ['student', 'tutor'].includes(socket.data.user.role);
      const peers = [];
      const publishing = canPublish && payload.media !== false;

      if (publishing) socket.data.mediaLessons.add(lessonId);
      else socket.data.mediaLessons.delete(lessonId);

      if (joined && !publishing)
        await deliver(
          lessonId,
          'webrtc:peer-left',
          { lessonId, peerId: socket.id },
          socket.id,
          true
        );

      if (publishing) {
        for (const id of io.sockets.adapter.rooms.get(room(lessonId)) || []) {
          const other = io.sockets.sockets.get(id);

          if (!other || id === socket.id || !other.data.mediaLessons.has(lessonId)) continue;

          try {
            const user = await allowed(other, lessonId, false, true);

            if (['tutor', 'student'].includes(user.role)) peers.push(peer(other, lessonId));
          } catch {}
        }

        if (!joined)
          await deliver(
            lessonId,
            'webrtc:peer-joined',
            { lessonId, ...peer(socket, lessonId) },
            socket.id,
            true
          );
      }

      return { lessonId, peers, canPublish, mediaJoined: publishing };
    });
    on('lesson:leave', async (payload) => {
      const lessonId = v.lessonId(payload);

      socket.data.lessons.delete(lessonId);

      const wasJoined = socket.data.mediaLessons.delete(lessonId);

      await socket.leave(room(lessonId));

      if (wasJoined && ['student', 'tutor'].includes(socket.data.user.role))
        await deliver(
          lessonId,
          'webrtc:peer-left',
          { lessonId, peerId: socket.id },
          socket.id,
          true
        );

      return { lessonId };
    });
    on('webrtc:leave', async (payload) => {
      const lessonId = v.lessonId(payload);
      const removed = socket.data.mediaLessons.delete(lessonId);

      if (removed)
        await deliver(
          lessonId,
          'webrtc:peer-left',
          { lessonId, peerId: socket.id },
          socket.id,
          true
        );

      return { lessonId };
    });
    on('webrtc:media-state', async (payload) => {
      const lessonId = v.lessonId(payload);

      await allowed(socket, lessonId, true, true);

      for (const key of ['microphone', 'camera', 'sharing'])
        if (typeof payload[key] !== 'boolean') throw fail('Invalid media state', 400);

      socket.data.mediaState.set(lessonId, {
        microphone: payload.microphone,
        camera: payload.camera,
        sharing: payload.sharing,
      });
      await deliver(
        lessonId,
        'webrtc:media-state',
        { lessonId, ...peer(socket, lessonId) },
        socket.id,
        true
      );

      return { lessonId };
    });
    on('chat:send', async (payload) => {
      const lessonId = v.lessonId(payload);

      await allowed(socket, lessonId, true);

      const message = await messages.send(
        socket.data.user,
        lessonId,
        payload.text,
        payload.clientMessageId
      );

      return message.toObject();
    });
    on('chat:read', async (payload) => {
      const lessonId = v.lessonId(payload);

      await allowed(socket, lessonId);

      return (await messages.markRead(socket.data.user, lessonId, payload.messageId)).toObject();
    });
    on('webrtc:signal', async (payload) => {
      const signal = v.signal(payload);

      await allowed(socket, signal.lessonId, true, true);

      const target = io.sockets.sockets.get(signal.to);

      if (!target || target.id === socket.id) throw fail('Peer unavailable', 404);

      await allowed(target, signal.lessonId, true, true);

      if (!target.connected || !target.data.lessons.has(signal.lessonId))
        throw fail('Peer unavailable', 404);

      target.emit('webrtc:signal', {
        lessonId: signal.lessonId,
        from: socket.id,
        userId: socket.data.user.id,
        type: signal.type,
        data: signal.data,
      });

      return { delivered: true };
    });
    socket.on('disconnect', () => {
      clearTimeout(expiry);

      for (const lessonId of socket.data.mediaLessons) {
        if (['student', 'tutor'].includes(socket.data.user.role))
          track(
            deliver(lessonId, 'webrtc:peer-left', { lessonId, peerId: socket.id }, socket.id, true)
          );
      }

      socket.data.lessons.clear();
      socket.data.mediaLessons.clear();
      socket.data.mediaState.clear();
    });
  });

  return {
    io,
    async close() {
      closing = true;
      unsubscribe.forEach((fn) => fn());
      await new Promise((resolve) => io.close(resolve));
      await Promise.allSettled([...tasks]);
    },
  };
};
