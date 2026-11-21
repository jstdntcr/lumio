function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}

function errorHandler(err, _req, res, _next) {
  const status = err.status || err.statusCode || 500;

  if (err.name === 'SequelizeValidationError' || err.name === 'SequelizeUniqueConstraintError') {
    return res.status(400).json({
      error: 'Validation error',
      details: err.errors?.map(e => ({ field: e.path, message: e.message })),
    });
  }

  if (err.name === 'SequelizeForeignKeyConstraintError') return res.status(400).json({ error: 'Referenced record does not exist or is still in use' });

  if (status >= 500 && process.env.NODE_ENV !== 'production') {
    console.error(err);
  }

  res.status(status).json({ error: status >= 500 ? 'Internal server error' : (err.message || 'Request failed') });
}

module.exports = { notFound, errorHandler };
