'use strict';
exports.get = (req, name) => {
  const part = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return part ? part.slice(name.length + 1) : undefined;
};
exports.options = () => ({ httpOnly: true, secure: process.env.COOKIE_SECURE === undefined ? process.env.NODE_ENV === 'production' : process.env.COOKIE_SECURE !== 'false', sameSite: 'lax', path: '/api/auth' });
exports.send = (res, result) => {
  const { refreshToken, refreshExpiresAt, ...body } = result;
  res.cookie('lumio_refresh', refreshToken, { ...exports.options(), expires: new Date(refreshExpiresAt * 1000) });
  res.set('Cache-Control', 'no-store');
  return res.json(body);
};
exports.origin = (req, res, next) => {
  const expected = new URL(process.env.CLIENT_URL || 'http://localhost:5173').origin;
  if ((req.headers.origin && req.headers.origin !== expected) || req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Origin not allowed' });
  if (!req.is('application/json')) return res.status(415).json({ error: 'application/json required' });
  next();
};
