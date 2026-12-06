'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const sharp = require('sharp');
const multer = require('multer');
const { User, sequelize } = require('../models');
const { fail, safeUser } = require('./auth');
const { synchronize } = require('./profileIdentity');
const directory = () => path.join(require('../storage/files').root(), 'avatars');
const pattern = /^[1-9]\d*-[-a-f0-9]{36}\.webp$/;
const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 2 },
}).single('avatar');

exports.upload = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next(fail('multipart/form-data required', 415));
  parse(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return next(fail('Use a photo up to 5 MB', 413));
    next(error);
  });
};

async function removeOwned(url, userId) {
  const key = url?.startsWith('/api/avatars/') ? url.slice('/api/avatars/'.length) : '';
  if (!pattern.test(key) || !key.startsWith(`${userId}-`)) return;
  await fs.unlink(path.join(directory(), key)).catch((error) => {
    if (error.code !== 'ENOENT') console.error('Avatar cleanup failed');
  });
}

exports.save = async (req, res, next) => {
  let url;
  try {
    if (!req.file || !['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype))
      throw fail('Use a JPEG, PNG or WebP photo up to 5 MB', 400);
    let bytes;
    try {
      const source = sharp(req.file.buffer, {
        limitInputPixels: 25000000,
        animated: false,
        failOn: 'warning',
      });
      const metadata = await source.metadata();
      if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1)
        throw new Error('Unsupported image');
      bytes = await source
        .rotate()
        .resize(512, 512, { fit: 'cover', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw fail('Invalid photo. Use JPEG, PNG or WebP up to 25 megapixels', 400);
    }
    await fs.mkdir(directory(), { recursive: true, mode: 0o700 });
    const key = `${req.user.id}-${randomUUID()}.webp`;
    await fs.writeFile(path.join(directory(), key), bytes, { flag: 'wx', mode: 0o600 });
    url = `/api/avatars/${key}`;
    let previous;
    const user = await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
      previous = user.avatarUrl;
      await synchronize(user, { avatarUrl: url }, transaction);
      return user;
    });
    await removeOwned(previous, user.id);
    res.json(safeUser(user));
  } catch (error) {
    if (url) await removeOwned(url, req.user.id);
    next(error);
  }
};

exports.remove = async (req, res, next) => {
  try {
    let previous;
    const user = await sequelize.transaction(async (transaction) => {
      const user = await User.findByPk(req.user.id, { transaction, lock: transaction.LOCK.UPDATE });
      previous = user.avatarUrl;
      await synchronize(user, { avatarUrl: null }, transaction);
      return user;
    });
    await removeOwned(previous, user.id);
    res.json(safeUser(user));
  } catch (error) {
    next(error);
  }
};

exports.get = async (req, res, next) => {
  if (!pattern.test(req.params.key)) return res.status(404).end();
  res.set({
    'Content-Type': 'image/webp',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'public, max-age=86400, immutable',
  });
  res.sendFile(path.join(directory(), req.params.key), (error) => {
    if (!error) return;
    if (res.headersSent) return next(error);
    if (error.code === 'ENOENT' || error.status === 404) return res.status(404).end();
    next(error);
  });
};
