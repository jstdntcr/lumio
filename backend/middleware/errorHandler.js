function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}

function errorHandler(err, _req, res, _next) {
  if (res.headersSent) return _next(err);

  if (err.name === 'MulterError')
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error:
        err.code === 'LIMIT_FILE_SIZE' ? 'Maximum file size is 50 MiB' : 'Invalid multipart upload',
      code: err.code,
    });

  const status = err.status || err.statusCode || 500;

  if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      error: 'Validation error',
      details: err.errors?.map((e) => ({ field: e.path, message: e.message })),
    });
  }

  if (err.code === 11000)
    return res.status(409).json({ error: 'Review already exists for this student and tutor' });

  if (['ValidationError', 'CastError'].includes(err.name))
    return res.status(400).json({ error: 'Invalid document data' });

  if (
    [
      'MongoNetworkError',
      'MongoServerSelectionError',
      'MongoNotConnectedError',
      'MongoTopologyClosedError',
    ].includes(err.name)
  )
    return res.status(503).json({ error: 'Document storage unavailable' });

  if (err.name === 'SequelizeForeignKeyConstraintError')
    return res.status(400).json({ error: 'Referenced record does not exist or is still in use' });

  if (['22001', '22003', '22007', '22008', '22P02'].includes(err.original?.code))
    return res.status(400).json({ error: 'Invalid field value or range' });

  if (status >= 500 && process.env.NODE_ENV !== 'production') {
    console.error(err);
  }

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message || 'Request failed',
    ...(status < 500 && /^(ADMIN_|SUBJECT_)/.test(err.code || '') ? { code: err.code } : {}),
  });
}

module.exports = { notFound, errorHandler };
