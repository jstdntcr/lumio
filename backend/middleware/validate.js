'use strict';

const { integer: int, timestamp: date } = require('../services/input');

module.exports = (req, res, next) => {
  const fail = (key) => res.status(400).json({ error: `Invalid ${key}` });
  const id = req.path.split('/')[2];

  if (id !== undefined && (!int(id) || +id < 1)) return fail('id');

  for (const [k, v] of Object.entries(req.query)) {
    if (typeof v !== 'string') return fail(k);

    if (
      ['tutorId', 'studentId', 'subjectId', 'lessonId', 'limit', 'offset'].includes(k) &&
      (!int(v) || +v < (k === 'offset' ? 0 : 1))
    )
      return fail(k);

    if (
      k === 'subjectIds' &&
      (v.length > 600 ||
        !/^\d+(,\d+)*$/.test(v) ||
        v.split(',').length > 50 ||
        v.split(',').some((id) => !int(id) || +id < 1))
    )
      return fail(k);

    if (
      ['minPrice', 'maxPrice'].includes(k) &&
      (!v.trim() || !Number.isFinite(+v) || +v < 0 || +v > Number.MAX_SAFE_INTEGER)
    )
      return fail(k);

    if (
      k === 'sort' &&
      req.path.startsWith('/tutors') &&
      !['rating', 'hourlyRate', 'experienceYears', 'reviewCount'].includes(v)
    )
      return fail(k);

    if (k === 'order' && !['ASC', 'DESC'].includes(v.toUpperCase())) return fail(k);

    if (k === 'minRating' && (!v.trim() || !Number.isFinite(+v) || +v < 0 || +v > 5))
      return fail(k);

    if (['from', 'to'].includes(k) && !date(v)) return fail(k);
  }

  if (req.query.subjectId && req.query.subjectIds) return fail('subjectIds');

  if (
    req.query.withoutSubject !== undefined &&
    (!req.path.startsWith('/lessons') || req.query.withoutSubject !== 'true' || req.query.subjectId)
  )
    return fail('withoutSubject');

  if (
    req.query.minPrice !== undefined &&
    req.query.maxPrice !== undefined &&
    +req.query.minPrice > +req.query.maxPrice
  )
    return fail('price range');

  if (req.query.from && req.query.to && Date.parse(req.query.from) > Date.parse(req.query.to))
    return fail('date range');

  const statuses = req.path.startsWith('/lessons')
    ? ['planned', 'done', 'cancelled']
    : req.path.startsWith('/bookings')
      ? ['pending', 'accepted', 'rejected']
      : null;

  if (statuses && req.query.status && !statuses.includes(req.query.status)) return fail('status');

  if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) return fail('body');

    for (const [k, v] of Object.entries(req.body)) {
      if (k === 'phone' && !require('../services/input').phone(v)) return fail('phone');
      if (
        ['studentIds', 'subjectIds', 'lessonIds', 'parentIds'].includes(k) &&
        (!Array.isArray(v) ||
          v.some((id) => !int(id) || +id < 1) ||
          new Set(v.map(Number)).size !== v.length)
      )
        return fail(k);

      if (
        ['userId', 'tutorId', 'studentId', 'subjectId', 'lessonId', 'parentId'].includes(k) &&
        v !== null &&
        (!int(v) || +v < 1)
      )
        return fail(k);

      if (['name', 'title', 'topic', 'fileUrl'].includes(k) && (typeof v !== 'string' || !v.trim()))
        return fail(k);

      if (['scheduledAt', 'requestedAt'].includes(k) && !date(v)) return fail(k);

      if (
        ['durationMinutes', 'hourlyRate', 'experienceYears', 'fileSize', 'grade'].includes(k) &&
        v !== null &&
        (!int(v) ||
          +v < (k === 'durationMinutes' ? 15 : k === 'grade' ? 1 : 0) ||
          (k === 'grade' && +v > 11))
      )
        return fail(k);

      if (k === 'durationMinutes' && (v === null || +v > 1440)) return fail(k);

      if (k === 'experienceYears' && v !== null && +v > 80) return fail(k);

      if (k === 'hourlyRate' && v !== null && +v > 1000000) return fail(k);

      if (k === 'goal' && v !== null && (typeof v !== 'string' || v.length > 2000)) return fail(k);

      if (k === 'isActive' && typeof v !== 'boolean') return fail(k);

      if (
        [
          'description',
          'bio',
          'city',
          'phone',
          'goal',
          'message',
          'notes',
          'meetingLink',
          'photoUrl',
          'fileName',
          'mimeType',
          'iconName',
        ].includes(k) &&
        v !== null &&
        typeof v !== 'string'
      )
        return fail(k);

      if (k === 'type' && !['file', 'link', 'video'].includes(v)) return fail(k);
    }
  }

  next();
};
