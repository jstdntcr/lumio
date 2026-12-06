'use strict';

const { isAllowedOrigin } = require('../config/origins');
const tabPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

exports.context = (req, res, next) => {
  let tab = req.headers['x-lumio-tab'];

  if (req.path === '/google' && req.query.tabId !== undefined) {
    if (tab && tab !== req.query.tabId)
      return res.status(400).json({ error: 'Conflicting tab identity' });

    tab = req.query.tabId;
  }

  if (
    req.path === '/google/callback' &&
    typeof req.query.state === 'string' &&
    req.query.state.includes('.')
  ) {
    const candidate = req.query.state.split('.')[0];

    if (tab && tab !== candidate)
      return res.status(400).json({ error: 'Conflicting tab identity' });

    tab = candidate;
  }

  if (tab !== undefined && (typeof tab !== 'string' || !tabPattern.test(tab)))
    return res.status(400).json({ error: 'Invalid tab identity' });

  req.authTab = tab;
  res.locals.authTab = tab;
  next();
};

exports.name = (context, name) => {
  const tab = context.authTab || context.locals?.authTab;

  return tab ? `${name}_${tab}` : name;
};

exports.clear = (res, name, options = exports.options()) =>
  res.clearCookie(exports.name(res, name), options);

exports.get = (req, name) => {
  name = exports.name(req, name);

  const part = (req.headers.cookie || '')
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(name + '='));

  return part ? part.slice(name.length + 1) : undefined;
};

exports.options = () => ({
  httpOnly: true,
  secure:
    process.env.COOKIE_SECURE === undefined
      ? process.env.NODE_ENV === 'production'
      : process.env.COOKIE_SECURE !== 'false',
  sameSite: 'lax',
  path: '/api/auth',
});

exports.setSession = (res, result) => {
  const { refreshToken, refreshExpiresAt, ...body } = result;

  res.cookie(exports.name(res, 'lumio_refresh'), refreshToken, {
    ...exports.options(),
    expires: new Date(refreshExpiresAt * 1000),
  });
  res.set('Cache-Control', 'no-store');

  return body;
};

exports.originOnly = (req, res, next) => {
  if (
    (req.headers.origin && !isAllowedOrigin(req.headers.origin)) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  )
    return res.status(403).json({ error: 'Origin not allowed' });

  next();
};

exports.origin = (req, res, next) =>
  exports.originOnly(req, res, () => {
    if (!req.is('application/json'))
      return res.status(415).json({ error: 'application/json required' });
    next();
  });

exports.send = (res, result) => res.json(exports.setSession(res, result));

exports.login = (res, result) => {
  if (result.mfaRequired) {
    exports.clear(res, 'lumio_refresh');
    res.set('Cache-Control', 'no-store');

    return res.status(202).json(result);
  }

  return exports.send(res, result);
};
