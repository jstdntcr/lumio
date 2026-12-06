'use strict';

const { authenticateToken } = require('../services/auth');

exports.authenticate = async (req, res, next) => {
  try {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization || '');

    if (!match) return res.status(401).json({ error: 'Authentication required' });

    req.user = (await authenticateToken(match[1])).user;
    next();
  } catch (e) {
    next(e);
  }
};

exports.roles =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' });
