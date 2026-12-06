'use strict';

const mongoose = require('mongoose');
const connection = mongoose.createConnection();
// Never queue application writes while the database is unavailable.
connection.on('error', () => {});

async function connect(uri = process.env.MONGO_URI) {
  if (!uri) throw new Error('MONGO_URI is required');

  if (connection.readyState !== 1)
    await connection.openUri(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      maxPoolSize: 10,
      bufferCommands: false,
      autoIndex: false,
    });

  const { Review, ChatMessage } = require('../mongo');

  await Promise.all([
    Review.createIndexes(),
    ChatMessage.createIndexes(),
    require('../mongo/LessonRecording').createIndexes(),
  ]);

  return connection;
}

const ready = (_req, res, next) =>
  connection.readyState === 1
    ? next()
    : res.status(503).json({ error: 'Document storage unavailable' });

module.exports = {
  connection,
  connect,
  ready,
  close: () => connection.close(),
};
