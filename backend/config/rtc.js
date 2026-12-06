'use strict';

const { createHmac } = require('node:crypto');
const { fail } = require('../services/auth');

function urls(value, protocols) {
  const values = (value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (
    values.some(
      (url) => !protocols.some((protocol) => url.startsWith(protocol)) || /[\s@]/.test(url)
    )
  )
    throw fail('Invalid RTC server configuration', 503);

  return values;
}

exports.configuration = (userId) => {
  const iceServers = [];
  const stun = urls(process.env.RTC_STUN_URLS ?? 'stun:stun.l.google.com:19302', [
    'stun:',
    'stuns:',
  ]);
  const turn = urls(process.env.RTC_TURN_URLS, ['turn:', 'turns:']);

  if (stun.length) iceServers.push({ urls: stun });

  const expiresAt = Date.now() + 3600000;

  if (turn.length) {
    const secret = process.env.RTC_TURN_SECRET;

    if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32)
      throw fail('TURN shared secret is not configured', 503);

    const username = `${Math.floor(expiresAt / 1000)}:${userId}`;

    iceServers.push({
      urls: turn,
      username,
      credential: createHmac('sha1', secret).update(username).digest('base64'),
    });
  }

  return { iceServers, turnConfigured: turn.length > 0, expiresAt };
};
