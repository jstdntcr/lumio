import { readFileSync } from 'node:fs';
import { X509Certificate, createPrivateKey, createPublicKey } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';

export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
export const certificateDirectory = fileURLToPath(new URL('../.certs/', import.meta.url));

export function lanAddresses() {
  return Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|virbr|tun|tap|wg|tailscale)/i.test(name))
    .sort(
      ([left], [right]) => Number(/^(en|eth|wl)/.test(right)) - Number(/^(en|eth|wl)/.test(left))
    )
    .flatMap(([, addresses]) => addresses || [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);
}

export function validateHost(host) {
  if (typeof host !== 'string' || isIP(host) !== 4) {
    throw new Error('LUMIO_DEV_HOST должен содержать IPv4-адрес ноутбука, например 192.168.1.39.');
  }

  return host;
}

export function port(value, fallback) {
  const parsed = Number(value || fallback);

  if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65535) {
    throw new Error('Порт должен быть целым числом от 1024 до 65535.');
  }

  return parsed;
}

export function readLocalHttps(directory = certificateDirectory, environment = process.env) {
  let settings;
  let cert;
  let key;
  let ca;

  try {
    settings = JSON.parse(readFileSync(`${directory}/config.json`, 'utf8'));
    cert = readFileSync(`${directory}/dev.pem`);
    key = readFileSync(`${directory}/dev-key.pem`);
    ca = readFileSync(`${directory}/rootCA.pem`);
  } catch {
    throw new Error('Сначала выполните npm run dev:https:setup из корня проекта.');
  }

  const host = validateHost(settings.host);
  const httpsPort = port(environment.LUMIO_HTTPS_PORT, 5173);
  const certificatePort = port(environment.LUMIO_CERT_PORT, 5174);
  const backendPort = port(environment.LUMIO_BACKEND_PORT, 5000);

  if (new Set([httpsPort, certificatePort, backendPort]).size !== 3) {
    throw new Error('Для frontend, backend и страницы сертификата нужны разные порты.');
  }

  const certificate = new X509Certificate(cert);
  const authority = new X509Certificate(ca);
  const publicKey = createPublicKey(createPrivateKey(key)).export({ type: 'spki', format: 'der' });
  const now = Date.now();

  if (
    !certificate.checkIP(host) ||
    !certificate.checkHost('localhost') ||
    !certificate.checkIP('127.0.0.1') ||
    !authority.ca ||
    !certificate.verify(authority.publicKey) ||
    !certificate.publicKey.export({ type: 'spki', format: 'der' }).equals(publicKey) ||
    [certificate, authority].some(
      (item) => now < Date.parse(item.validFrom) || now >= Date.parse(item.validTo)
    )
  ) {
    throw new Error('Сертификаты не подходят или истекли. Повторите npm run dev:https:setup.');
  }

  return {
    host,
    httpsPort,
    certificatePort,
    backendPort,
    cert,
    key,
    ca,
    origin: `https://${host}:${httpsPort}`,
    certificateUrl: `http://${host}:${certificatePort}`,
    phoneCertificate: authority.raw,
    fingerprint: authority.fingerprint256,
  };
}

export function certificatePage(config) {
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lumio — HTTPS на iPhone</title>
<style>body{margin:0;background:#f5ead8;color:#201e1d;font:17px/1.6 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:24px}h1{font-size:28px;line-height:1.2}a{color:#643312}a.button{display:inline-block;padding:12px 18px;background:#c67139;color:#201e1d;border-radius:4px;text-decoration:none;font-weight:600}li{margin:14px 0}code{overflow-wrap:anywhere}p{overflow-wrap:anywhere}</style></head>
<body><main><h1>Lumio: подключение iPhone</h1>
<p>Установите сертификат этого ноутбука, чтобы Safari разрешил камеру и микрофон.</p>
<p><a class="button" href="/lumio-ca.cer">Скачать сертификат</a></p>
<ol><li>Откройте скачанный сертификат и разрешите загрузку профиля.</li>
<li>Откройте «Настройки → Профиль загружен → Установить». Если пункта нет: «Основные → VPN и управление устройством».</li>
<li>Откройте «Настройки → Основные → Об этом устройстве → Доверие сертификатам» и включите полное доверие установленному сертификату mkcert.</li>
<li>Вернитесь в Safari и откройте Lumio. При входе в звонок разрешите камеру и микрофон.</li></ol>
<p><a class="button" href="${config.origin}">Открыть Lumio</a></p>
<p>Адрес: <a href="${config.origin}">${config.origin}</a>. На ноутбуке используйте тот же адрес.</p>
<p>Отпечаток сертификата SHA-256 — сравните с терминалом ноутбука:<br><code>${config.fingerprint}</code></p>
<p>После тестирования сертификат можно удалить в «VPN и управление устройством».</p>
</main></body></html>`;
}

export function certificateHandler(config) {
  const page = certificatePage(config);

  return (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
    );

    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    const path = new URL(request.url, 'http://localhost').pathname;

    if (path === '/lumio-ca.cer') {
      response.writeHead(200, {
        'Content-Type': 'application/x-x509-ca-cert',
        'Content-Disposition': 'attachment; filename="Lumio-Local-CA.cer"',
      });
      response.end(request.method === 'HEAD' ? undefined : config.phoneCertificate);
    } else if (path === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(request.method === 'HEAD' ? undefined : page);
    } else {
      response.writeHead(404);
      response.end();
    }
  };
}
