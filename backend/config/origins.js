'use strict';

const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];

function allowedOrigins() {
  const configured = new URL(process.env.CLIENT_URL || 'http://localhost:5173');
  const origins = new Set([configured.origin]);
  // Vite prints 127.0.0.1, while local instructions commonly use localhost.
  // Only equivalent loopback origins on the configured port/protocol are aliases.
  if (process.env.NODE_ENV !== 'production' && loopbackHosts.includes(configured.hostname)) {
    for (const host of loopbackHosts) {
      origins.add(`${configured.protocol}//${host}${configured.port ? `:${configured.port}` : ''}`);
    }
  }

  return origins;
}

function isAllowedOrigin(origin) {
  return typeof origin === 'string' && allowedOrigins().has(origin);
}

module.exports = { allowedOrigins, isAllowedOrigin };
