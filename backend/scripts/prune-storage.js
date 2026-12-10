'use strict';

require('dotenv').config();

const fs = require('node:fs/promises');
const path = require('node:path');
const files = require('../storage/files');
const { Material, HomeworkSubmission, sequelize } = require('../models');

async function prune() {
  await files.init();

  const [materials, submissions] = await Promise.all([
    Material.scope('withStorage').findAll({ attributes: ['storageKey'] }),
    HomeworkSubmission.findAll({ attributes: ['storageKey'] }),
  ]);
  const keys = new Set([...materials, ...submissions].map((record) => record.storageKey));
  let removed = 0;

  for (const directory of [files.root(), files.staging()]) {
    for (const name of await fs.readdir(directory)) {
      if (!/^[a-f\d-]{36}\.(pdf|docx|pptx|zip|jpg|jpeg|png|webp|tmp)$/.test(name) || keys.has(name))
        continue;

      const filename = path.join(directory, name);
      const stat = await fs.lstat(filename);

      if (stat.isFile() && Date.now() - stat.mtimeMs > 24 * 60 * 60 * 1000) {
        await fs.unlink(filename);
        removed++;
      }
    }
  }

  return removed;
}

module.exports = { prune };

if (require.main === module) {
  (async () => {
    try {
      console.log(`Removed ${await prune()} orphaned files older than 24 hours`);
    } catch {
      console.error('Storage cleanup failed; check DB and upload directory');
      process.exitCode = 1;
    } finally {
      await sequelize.close();
    }
  })();
}
