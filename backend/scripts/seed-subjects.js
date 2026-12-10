'use strict';

const { Subject, sequelize } = require('../models');
const { subjects } = require('./fixtures/demo-catalog');

async function main() {
  try {
    await sequelize.transaction(async (transaction) => {
      for (const [name, iconName] of Object.values(subjects)) {
        await Subject.findOrCreate({ where: { name }, defaults: { iconName }, transaction });
      }
    });
  } finally {
    await sequelize.close();
  }
}

main().catch((error) => {
  console.error('Unable to initialize the subject catalog:', error.message);
  process.exitCode = 1;
});
