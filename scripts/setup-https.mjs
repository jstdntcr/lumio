import { mkdirSync, writeFileSync, readFileSync, chmodSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { X509Certificate } from 'node:crypto';
import { delimiter } from 'node:path';
import { certificateDirectory, lanAddresses, validateHost } from './local-https.mjs';

try {
  const host = validateHost(process.env.LUMIO_DEV_HOST || lanAddresses()[0]);
  const localTools = `${homedir()}/.local/share/lumio-https-tools/usr/bin`;
  const path = [localTools, process.env.PATH].filter(Boolean).join(delimiter);
  const environment = { ...process.env, PATH: path };
  const run = (arguments_, options = {}) => {
    const result = spawnSync('mkcert', arguments_, {
      env: environment,
      encoding: 'utf8',
      ...options,
    });

    if (result.error?.code === 'ENOENT') {
      throw new Error('Установите mkcert и certutil: sudo apt install mkcert libnss3-tools.');
    }

    if (result.error || result.status !== 0) {
      throw new Error(result.error?.message || result.stderr || 'mkcert завершился с ошибкой.');
    }

    return result.stdout?.trim() || '';
  };

  mkdirSync(certificateDirectory, { recursive: true, mode: 0o700 });
  run([
    '-cert-file',
    `${certificateDirectory}/dev.pem`,
    '-key-file',
    `${certificateDirectory}/dev-key.pem`,
    host,
    'localhost',
    '127.0.0.1',
    '::1',
  ]);
  chmodSync(`${certificateDirectory}/dev-key.pem`, 0o600);
  const caRoot = run(['-CAROOT']);
  const ca = readFileSync(`${caRoot}/rootCA.pem`);
  writeFileSync(`${certificateDirectory}/rootCA.pem`, ca);
  writeFileSync(`${certificateDirectory}/lumio-ca.cer`, new X509Certificate(ca).raw);
  writeFileSync(`${certificateDirectory}/config.json`, JSON.stringify({ host }, null, 2) + '\n');

  if (process.platform === 'linux') {
    run(['-install'], { env: { ...environment, TRUST_STORES: 'nss' } });
    const label = `Lumio local HTTPS ${new X509Certificate(ca).fingerprint256.slice(0, 17)}`;

    for (const database of [`${homedir()}/.pki/nssdb`, `${homedir()}/.local/share/pki/nssdb`]) {
      if (!existsSync(`${database}/cert9.db`)) continue;

      const imported = spawnSync(
        'certutil',
        [
          '-A',
          '-d',
          `sql:${database}`,
          '-n',
          label,
          '-t',
          'C,,',
          '-i',
          `${certificateDirectory}/rootCA.pem`,
        ],
        { env: environment, encoding: 'utf8' }
      );

      if (imported.error || imported.status !== 0)
        throw new Error(imported.error?.message || imported.stderr);
    }
  } else {
    run(['-install'], { stdio: 'inherit' });
  }

  console.log(`HTTPS готов: https://${host}:5173`);
  console.log(
    'Доверие установлено в пользовательское хранилище браузера. Перезапустите Chrome, если он уже открыт.'
  );
  console.log('Запуск: npm run dev:https');
  console.log(`iPhone: http://${host}:5174 — скачать сертификат и включить доверие в настройках.`);
  console.log(`SHA-256 CA: ${new X509Certificate(ca).fingerprint256}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
