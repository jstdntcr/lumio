import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { createServer as createHttpsServer, get as httpsGet } from 'node:https';
import { certificateHandler, readLocalHttps, validateHost, port } from './local-https.mjs';

let directory;
let config;

before(() => {
  directory = mkdtempSync(`${tmpdir()}/lumio-local-https-`);
  const openssl = (args) => execFileSync('openssl', args, { cwd: directory, stdio: 'ignore' });
  openssl([
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '1',
    '-subj',
    '/CN=Lumio test CA',
    '-keyout',
    'ca-key.pem',
    '-out',
    'rootCA.pem',
    '-addext',
    'basicConstraints=critical,CA:TRUE',
  ]);
  openssl([
    'req',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-subj',
    '/CN=localhost',
    '-keyout',
    'dev-key.pem',
    '-out',
    'dev.csr',
    '-addext',
    'subjectAltName=DNS:localhost,IP:127.0.0.1',
  ]);
  openssl([
    'x509',
    '-req',
    '-in',
    'dev.csr',
    '-CA',
    'rootCA.pem',
    '-CAkey',
    'ca-key.pem',
    '-CAcreateserial',
    '-days',
    '1',
    '-copy_extensions',
    'copy',
    '-out',
    'dev.pem',
  ]);
  writeFileSync(`${directory}/config.json`, JSON.stringify({ host: '127.0.0.1' }));
  config = readLocalHttps(directory, {});
});

after(() => rmSync(directory, { recursive: true, force: true }));

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

async function close(server) {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}

function tlsRequest(options) {
  return new Promise((resolve, reject) => {
    httpsGet({ hostname: '127.0.0.1', ...options }, (response) => {
      const authorized = response.socket.authorized;
      let body = '';
      response.on('data', (chunk) => {
        body += chunk;
      });
      response.on('end', () => resolve({ authorized, status: response.statusCode, body }));
    }).on('error', reject);
  });
}

describe('local HTTPS setup', () => {
  it('validates addresses, ports and missing configuration', () => {
    assert.equal(validateHost('192.168.1.39'), '192.168.1.39');
    for (const host of ['example.com', '<script>', '0.0.0.999', undefined])
      assert.throws(() => validateHost(host));
    for (const value of ['abc', '1023', '65536', '5173.5']) assert.throws(() => port(value, 5173));
    assert.equal(port(undefined, 5173), 5173);
    assert.throws(() => readLocalHttps(`${directory}/missing`, {}), /dev:https:setup/);
    assert.throws(() => readLocalHttps(directory, { LUMIO_CERT_PORT: '5173' }), /разные порты/);
  });

  it('checks SAN, matching private key and CA before starting servers', () => {
    assert.equal(config.origin, 'https://127.0.0.1:5173');
    assert.equal(config.certificateUrl, 'http://127.0.0.1:5174');
    assert.ok(config.phoneCertificate.length > 0);
    writeFileSync(`${directory}/config.json`, JSON.stringify({ host: '192.168.1.99' }));
    assert.throws(() => readLocalHttps(directory, {}), /Сертификаты/);
    writeFileSync(`${directory}/config.json`, JSON.stringify({ host: '127.0.0.1' }));
    const key = readFileSync(`${directory}/dev-key.pem`);
    writeFileSync(`${directory}/dev-key.pem`, readFileSync(`${directory}/ca-key.pem`));
    assert.throws(() => readLocalHttps(directory, {}), /Сертификаты/);
    writeFileSync(`${directory}/dev-key.pem`, key);
  });

  it('serves a verifiable TLS chain and rejects untrusted or mismatched certificates', async () => {
    const server = createHttpsServer({ cert: config.cert, key: config.key }, (_request, response) =>
      response.end('Lumio TLS')
    );
    const port = await listen(server);
    try {
      assert.deepEqual(await tlsRequest({ port, ca: config.ca }), {
        authorized: true,
        status: 200,
        body: 'Lumio TLS',
      });
      await assert.rejects(tlsRequest({ port }));
      await assert.rejects(tlsRequest({ port, ca: config.ca, servername: 'other.example.test' }), {
        code: 'ERR_TLS_CERT_ALTNAME_INVALID',
      });
    } finally {
      await close(server);
    }
  });

  it('shares only the public CA and iPhone instructions, never private files', async () => {
    const server = createServer(certificateHandler(config));
    const port = await listen(server);
    const base = `http://127.0.0.1:${port}`;
    try {
      const page = await fetch(base);
      const text = await page.text();
      assert.match(text, /Доверие сертификатам/);
      assert.ok(text.includes(config.origin));
      assert.ok(text.includes(config.fingerprint));
      assert.ok(!text.includes('PRIVATE KEY'));
      const cert = await fetch(`${base}/lumio-ca.cer`);
      assert.equal(cert.headers.get('content-type'), 'application/x-x509-ca-cert');
      assert.equal(cert.headers.get('cache-control'), 'no-store');
      assert.deepEqual(Buffer.from(await cert.arrayBuffer()), config.phoneCertificate);
      for (const path of [
        '/dev-key.pem',
        '/rootCA-key.pem',
        '/.env',
        '/.certs/dev-key.pem',
        '/%2e%2e/backend/.env',
      ]) {
        assert.equal((await fetch(base + path)).status, 404);
      }
      assert.equal((await fetch(base, { method: 'POST' })).status, 405);
    } finally {
      await close(server);
    }
  });
});
