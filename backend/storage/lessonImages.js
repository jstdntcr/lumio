'use strict';

const sharp = require('sharp');
const { fail } = require('../services/auth');

const formats = {
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
};

async function readImage(input) {
  const image = sharp(input, { limitInputPixels: 25000000, animated: false, failOn: 'warning' });
  const { format, pages } = await image.metadata();

  if (!Object.values(formats).includes(format) || (pages || 1) > 1)
    throw new Error('Unsupported image');

  return { image, format };
}

exports.homeworkImage = async (file, extension) => {
  if (!formats[extension]) return null;

  try {
    const { format } = await readImage(file.path);

    if (format !== formats[extension]) throw new Error('Incorrect extension');

    return 'image/' + format;
  } catch {
    throw fail('Use a valid JPEG, PNG or WebP photo up to 25 megapixels', 400);
  }
};

exports.boardImage = async (file) => {
  try {
    const { image } = await readImage(file.buffer);

    return await image
      .rotate()
      .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw fail('Use a valid JPEG, PNG or WebP photo up to 25 megapixels', 400);
  }
};
