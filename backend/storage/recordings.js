'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const root = () => path.join(require('./files').root(), '.recordings');

function location(key) {
  if (!/^[a-f0-9]{24}-\d{1,3}-[a-f0-9]{64}\.(webm|mp4|ogg|wav)$/.test(key))
    throw Error('Invalid recording key');

  return path.join(root(), key);
}

async function put(key, bytes) {
  await fs.mkdir(root(), { recursive: true, mode: 0o700 });

  try {
    await fs.writeFile(location(key), bytes, { flag: 'wx', mode: 0o600 });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
}

async function remove(key) {
  await fs.unlink(location(key)).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
}

const read = (key) => fs.readFile(location(key));

async function prune(referenced) {
  let names;

  try {
    names = await fs.readdir(root());
  } catch (e) {
    if (e.code === 'ENOENT') return;

    throw e;
  }

  for (const name of names) {
    if (referenced.has(name) || !/^\w{24}-\d{1,3}-[a-f0-9]{64}\.(webm|mp4|ogg|wav)$/.test(name))
      continue;

    const stat = await fs.lstat(location(name));

    if (stat.isFile() && Date.now() - stat.mtimeMs > 3600000) await remove(name);
  }
}
// Reject obvious non-audio uploads; the transcription service performs full media decoding.
function format(bytes, mime) {
  const type = mime?.split(';')[0];

  if (type === 'audio/webm' && bytes.subarray(0, 4).equals(Buffer.from('1a45dfa3', 'hex')))
    return 'webm';

  if (type === 'audio/ogg' && bytes.subarray(0, 4).toString() === 'OggS') return 'ogg';

  if (type === 'audio/mp4' && bytes.subarray(4, 8).toString() === 'ftyp') return 'mp4';

  if (
    type === 'audio/wav' &&
    bytes.subarray(0, 4).toString() === 'RIFF' &&
    bytes.subarray(8, 12).toString() === 'WAVE'
  )
    return 'wav';

  throw Object.assign(Error('Invalid audio container'), { status: 400 });
}

module.exports = { root, location, put, remove, read, format, prune };
