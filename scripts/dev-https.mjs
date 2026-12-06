import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { certificateHandler, lanAddresses, projectRoot, readLocalHttps } from './local-https.mjs';

const children = [];
let certificateServer;
let stopping = false;

function stop(code = 0) {
  if (stopping) return;

  stopping = true;
  process.exitCode = code;
  certificateServer?.close();

  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
  }

  const timeout = setTimeout(() => {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  }, 12000);

  timeout.unref();
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());

async function assertPortAvailable(port) {
  const server = createTcpServer();

  await new Promise((resolve, reject) => {
    server.once('error', () =>
      reject(
        new Error(
          `Порт ${port} занят или недоступен. Остановите прежний dev-сервер и повторите запуск.`
        )
      )
    );
    server.listen(port, '0.0.0.0', resolve);
  });
  await new Promise((resolve) => server.close(resolve));
}

function start(name, script, arguments_, cwd, env) {
  const child = spawn(process.execPath, [script, ...arguments_], { cwd, env, stdio: 'inherit' });

  children.push(child);
  child.on('error', (error) => {
    console.error(`${name}: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code) => {
    if (!stopping) {
      console.error(`${name} остановлен (${code ?? 'signal'}).`);
      stop(code || 1);
    }
  });
}

try {
  const config = readLocalHttps();

  if (!lanAddresses().includes(config.host)) {
    throw new Error('LAN-адрес ноутбука изменился. Повторите npm run dev:https:setup.');
  }

  for (const port of [config.backendPort, config.httpsPort, config.certificatePort]) {
    await assertPortAvailable(port);
  }

  const require = createRequire(new URL('../backend/package.json', import.meta.url));
  let local = {};

  try {
    local = require('dotenv').parse(readFileSync(`${projectRoot}/backend/.env`));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const backendEnvironment = {
    ...local,
    ...process.env,
    NODE_ENV: 'development',
    CLIENT_URL: config.origin,
    COOKIE_SECURE: 'true',
    PORT: String(config.backendPort),
  };
  const callback = `${config.origin}/api/auth/google/callback`;

  if (backendEnvironment.GOOGLE_CALLBACK_URL !== callback) {
    backendEnvironment.GOOGLE_CALLBACK_URL = '';
  }

  certificateServer = createServer(certificateHandler(config));
  certificateServer.on('error', (error) => {
    console.error(`Страница сертификата: ${error.message}`);
    stop(1);
  });
  await new Promise((resolve, reject) => {
    certificateServer.once('error', reject);
    certificateServer.listen(config.certificatePort, '0.0.0.0', resolve);
  });

  console.log(`Lumio: ${config.origin}`);
  console.log(`Установка на iPhone: ${config.certificateUrl}`);
  console.log(`SHA-256 CA: ${config.fingerprint}`);
  console.log('На ноутбуке используйте тот же HTTPS-адрес. Ctrl+C остановит все три сервера.');

  start('Backend', 'server.js', [], `${projectRoot}/backend`, backendEnvironment);
  start(
    'Frontend',
    'node_modules/vite/bin/vite.js',
    ['--host', '0.0.0.0', '--port', String(config.httpsPort)],
    `${projectRoot}/frontend`,
    {
      ...process.env,
      LUMIO_HTTPS: '1',
      DEV_API_TARGET: `http://127.0.0.1:${config.backendPort}`,
    }
  );
} catch (error) {
  console.error(error.message);
  stop(1);
}
