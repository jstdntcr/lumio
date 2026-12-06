require('dotenv').config();
require('./config/network')();
const app = require('./app');
const { createServer } = require('node:http');
const db = require('./models');
const mongo = require('./config/mongo');
let server;
let realtime;
let stopRecordings;
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  const timeout = setTimeout(() => process.exit(1), 10000);
  timeout.unref();
  try {
    stopRecordings?.();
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
  try {
    require('./config/auth')();
    require('./config/mfa').encryptionKey();
    await db.sequelize.authenticate();
    await require('./storage/files').init();
    await require('./scripts/prune-storage').prune();
    await mongo.connect();
    await require('./services/reviews').syncAll();
    stopRecordings = require('./services/recordingWorker').start();
    if (stopping) return;
    server = createServer(app);
    realtime = require('./realtime').attach(server);
    server.listen(process.env.PORT || 5000, () =>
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
  } catch (e) {
    // Connection errors can contain credentials; do not print raw driver errors.
    console.error(
      'Startup failed: check auth settings, database URLs, migrations and database availability'
    );
    await stop(1);
  }
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
start();
