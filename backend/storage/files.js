'use strict';

const path = require('node:path');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const yauzl = require('yauzl');
const { fail } = require('../services/auth');
const root = () => path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '../uploads'));
const staging = () => path.join(root(), '.staging');
const keyPath = (key) => {
  if (typeof key !== 'string' || !/^[a-f\d-]{36}\.(pdf|docx|pptx|zip|jpg|jpeg|png|webp)$/.test(key))
    throw fail('Invalid storage key', 500);

  return path.join(root(), key);
};

async function init() {
  await fs.mkdir(staging(), { recursive: true, mode: 0o700 });
}

async function remove(key) {
  try {
    await fs.unlink(keyPath(key));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}

function originalName(file) {
  let original = file.originalname;

  if ([...original].every((c) => c.charCodeAt(0) <= 255)) {
    try {
      original = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(original, 'latin1'));
    } catch {}
  }

  return original
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
}

async function inspect(file) {
  const name = originalName(file);
  const extension = path.extname(name).toLowerCase();
  const mime = {
    '.pdf': 'application/pdf',
    '.zip': 'application/zip',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  }[extension];

  if (!mime || !name || name.length > 255) throw fail('Allowed files: PDF, DOCX, PPTX, ZIP', 400);

  const handle = await fs.open(file.path, constants.O_RDONLY | constants.O_NOFOLLOW);
  let header;

  try {
    const b = Buffer.alloc(5);

    await handle.read(b, 0, 5, 0);
    header = b;
  } finally {
    await handle.close();
  }

  if (extension === '.pdf') {
    if (header.toString() !== '%PDF-') throw fail('File content does not match PDF', 400);
  } else {
    if (![0x04034b50, 0x06054b50].includes(header.readUInt32LE(0)))
      throw fail('Invalid ZIP container', 400);

    await new Promise((resolve, reject) => {
      yauzl.open(file.path, { lazyEntries: true, autoClose: true }, (error, zip) => {
        if (error) return reject(fail('Invalid ZIP container', 400));

        let count = 0;
        let contentTypes = false;
        let document = false;
        const invalid = () => {
          zip.close();
          reject(fail('Invalid or unsupported archive', 400));
        };

        zip.on('error', invalid);
        zip.on('entry', (entry) => {
          if (++count > 10000 || entry.generalPurposeBitFlag & 1) return invalid();

          if (entry.fileName === '[Content_Types].xml') contentTypes = true;

          if (
            entry.fileName ===
            (extension === '.docx' ? 'word/document.xml' : 'ppt/presentation.xml')
          )
            document = true;

          zip.readEntry();
        });
        zip.on('end', () =>
          extension === '.zip' || (contentTypes && document)
            ? resolve()
            : reject(fail('Office container does not match its extension', 400))
        );
        zip.readEntry();
      });
    });
  }

  return { name, extension, mime };
}

module.exports = { root, staging, keyPath, init, remove, inspect, originalName };
