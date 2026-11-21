'use strict';
const { fail } = require('../services/auth');
const integer = value => ['number','string'].includes(typeof value) && /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
exports.sqlId = value => { if (!integer(value)) throw fail('Invalid identifier', 400); return Number(value); };
exports.mongoId = value => { if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw fail('Invalid document identifier', 400); return value; };
exports.page = query => {
  const limit = query.limit === undefined ? 50 : exports.sqlId(query.limit);
  const before = query.before === undefined ? undefined : exports.mongoId(query.before);
  return { limit: Math.min(limit, 100), before };
};
exports.text = (value, max) => { if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw fail(`Text must contain 1–${max} characters`, 400); return value.trim(); };
exports.rating = value => { if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 5) throw fail('rating must be an integer from 1 to 5', 400); return value; };
exports.run = action => (req, res, next) => Promise.resolve().then(() => action(req, res)).catch(next);
