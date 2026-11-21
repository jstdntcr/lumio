'use strict';
const { User } = require('../models');
const { verify } = require('../services/auth');
exports.authenticate = async (req, res, next) => {
  try {
    const match = /^Bearer (\S+)$/.exec(req.headers.authorization || '');
    if (!match) return res.status(401).json({ error: 'Authentication required' });
    const claims = verify(match[1]);
    const user = await User.findByPk(claims.sub, { attributes: ['id','email','name','avatarUrl','role','locale','currency','isActive','tokenVersion'] });
    if (!user || !user.isActive || user.tokenVersion !== claims.ver) return res.status(401).json({ error: 'Session expired' });
    req.user = user;
    next();
  } catch (e) { next(e); }
};
exports.roles = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Forbidden' });
