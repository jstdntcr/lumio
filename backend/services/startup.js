'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { QueryTypes } = require('sequelize');

async function assertMigrations(sequelize) {
  const migrations = (await fs.readdir(path.join(__dirname, '../migrations')))
    .filter((name) => name.endsWith('.js'))
    .sort();
  let applied;

  try {
    applied = await sequelize.query('SELECT name FROM "SequelizeMeta"', {
      type: QueryTypes.SELECT,
    });
  } catch (error) {
    if ((error.original?.code || error.parent?.code) !== '42P01') throw error;

    applied = [];
  }

  const completed = new Set(applied.map((row) => row.name));
  const pending = migrations.filter((name) => !completed.has(name));

  if (pending.length) {
    throw Object.assign(new Error('Database migrations are pending'), {
      code: 'MIGRATIONS_PENDING',
    });
  }
}

function startupFailure(stage, error) {
  const code = error.original?.code || error.parent?.code || error.code;

  if (code === 'MIGRATIONS_PENDING')
    return 'Database migrations are pending. Run "npm run db:migrate" in backend, then restart the server.';

  if (['42703', '42P01'].includes(code))
    return 'Database schema is incomplete. Run "npm run db:migrate" in backend, then restart the server.';

  if (code === '28P01')
    return 'PostgreSQL authentication failed. Check the credentials in DATABASE_URL.';

  const messages = {
    auth: 'Invalid authentication configuration. Check JWT_SECRET, JWT_REFRESH_SECRET and token expiry settings.',
    mfa: 'Invalid Authenticator configuration. Check MFA_ENCRYPTION_KEY: a distinct 64-character hexadecimal key is required.',
    postgres: 'Cannot connect to PostgreSQL. Check database availability and DATABASE_URL.',
    migrations:
      'Cannot check database migrations. Check PostgreSQL access and the migrations directory.',
    storage: 'Cannot initialize file storage. Check UPLOAD_DIR permissions and database access.',
    mongo:
      'Cannot connect to MongoDB or initialize its indexes. Check database availability and MONGO_URI.',
    ratings: 'Cannot rebuild tutor ratings. Check PostgreSQL schema and MongoDB availability.',
    recordings: 'Cannot start recording processing. Check document storage and AI configuration.',
    http: 'Cannot initialize the HTTP server. Check the server configuration.',
  };

  return (
    messages[stage] ||
    'Initialization failed. Check server configuration and database availability.'
  );
}

module.exports = { assertMigrations, startupFailure };
