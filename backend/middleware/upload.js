'use strict';

const multer = require('multer');
const { randomUUID } = require('node:crypto');
const files = require('../storage/files');
const { fail } = require('../services/auth');
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const parse = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) =>
      files.init().then(() => callback(null, files.staging()), callback),
    filename: (_req, _file, callback) => callback(null, randomUUID() + '.tmp'),
  }),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
    fields: 8,
    fieldSize: 16384,
    parts: 10,
    fieldNameSize: 64,
  },
}).single('file');

exports.upload = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next(fail('multipart/form-data required', 415));

  parse(req, res, next);
};

exports.MAX_UPLOAD_BYTES = MAX_UPLOAD_BYTES;
