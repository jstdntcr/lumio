require('dotenv').config();

require('./config/network')();

const app = require('./app');
const { createServer } = require('node:http');
const db = require('./models');
const mongo = require('./config/mongo');
const { assertMigrations, startupFailure } = require('./services/startup');
let server;
let realtime;
let stopRecordings;
let stopMail;
let stopping = false;

async function stop(code = 0) {
  if (stopping) return;

  stopping = true;

  const timeout = setTimeout(() => process.exit(1), 10000);

  timeout.unref();

  try {
    stopRecordings?.();
    await stopMail?.();
    await require('./services/groqTransport').close();

    if (realtime) await realtime.close();
    else if (server) await new Promise((resolve) => server.close(resolve));

    await Promise.all([mongo.close(), db.sequelize.close()]);
    process.exitCode = code;
  } catch {
    process.exitCode = 1;
  } finally {
    clearTimeout(timeout);
  }
}

async function start() {
  let stage = 'auth';

  try {
    require('./config/auth')();
    stage = 'mfa';
    require('./config/mfa').encryptionKey();
    stage = 'postgres';
    await db.sequelize.authenticate();
    stage = 'migrations';
    await assertMigrations(db.sequelize);
    stage = 'storage';
    await require('./storage/files').init();
    await require('./scripts/prune-storage').prune();
    stage = 'mongo';
    await mongo.connect();
    stage = 'ratings';
    await require('./services/reviews').syncAll();
    stage = 'recordings';
    stopRecordings = require('./services/recordingWorker').start();
    await require('./services/mail').prune();
    stopMail = require('./services/mail').start();

    if (stopping) return;

    stage = 'http';
    server = createServer(app);
    realtime = require('./realtime').attach(server);
    server.listen({ port: Number(process.env.PORT || 5000), host: process.env.BIND_HOST }, () =>
      console.log('Lumio server started; PostgreSQL, MongoDB and Socket.IO connected')
    );
    server.on('error', (error) => {
      const port = process.env.PORT || 5000;

      if (error.code === 'EADDRINUSE')
        console.error(
          `Port ${port} is already in use. Stop the other backend instance or choose a different PORT.`
        );
      else if (error.code === 'EACCES')
        console.error(`Permission denied when binding HTTP port ${port}.`);
      else console.error('HTTP server failed');

      void stop(1);
    });
  } catch (error) {
    console.error(`Startup failed: ${startupFailure(stage, error)}`);
    await stop(1);
  }
}

process.on('SIGINT', () => void stop());

process.on('SIGTERM', () => void stop());

start();
