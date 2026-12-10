'use strict';

const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { pipeline } = require('node:stream/promises');
const files = require('./files');
const { fail } = require('../services/auth');

module.exports = async function download(req, res, file) {
  let handle;

  try {
    try {
      handle = await fs.open(
        files.keyPath(file.storageKey),
        constants.O_RDONLY | constants.O_NOFOLLOW
      );
    } catch (error) {
      if (['ENOENT', 'ELOOP'].includes(error.code)) throw fail('File not found', 404);

      throw error;
    }

    const stat = await handle.stat();

    if (!stat.isFile()) throw fail('File not found', 404);

    res.attachment(file.fileName);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(stat.size),
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': 'sandbox',
    });

    if (req.method === 'HEAD') {
      await handle.close();
      handle = null;

      return res.end();
    }

    const stream = handle.createReadStream();
    handle = null;
    await pipeline(stream, res).catch((error) => {
      if (!req.destroyed) throw error;
    });
  } catch (error) {
    if (handle) await handle.close();

    throw error;
  }
};
