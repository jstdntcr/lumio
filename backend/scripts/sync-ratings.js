'use strict';

require('dotenv').config();

const mongo = require('../config/mongo');
const { sequelize } = require('../models');

async function main() {
  try {
    await sequelize.authenticate();
    await mongo.connect();
    await require('../services/reviews').syncAll();
    console.log('Tutor rating projections rebuilt');
  } catch (e) {
    console.error('Rating rebuild failed; check database connectivity');
    process.exitCode = 1;
  } finally {
    await mongo.close();
    await sequelize.close();
  }
}

main();
