'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { assertMigrations, startupFailure } = require('../services/startup');

async function migrations() {
  return (await fs.readdir(path.join(__dirname, '../migrations')))
    .filter((name) => name.endsWith('.js'))
    .map((name) => ({ name }));
}

test('Startup rejects missing migrations with an actionable diagnostic', async () => {
  const applied = await migrations();

  await assertMigrations({ query: async () => applied });
  await assert.rejects(assertMigrations({ query: async () => applied.slice(0, -1) }), (error) => {
    assert.equal(error.code, 'MIGRATIONS_PENDING');
    assert.match(startupFailure('migrations', error), /npm run db:migrate/);
    return true;
  });
});

test('An unmigrated database is diagnosed; unrelated SQL failures are preserved', async () => {
  await assert.rejects(
    assertMigrations({
      query: async () => {
        throw { original: { code: '42P01' } };
      },
    }),
    { code: 'MIGRATIONS_PENDING' }
  );

  const unavailable = Object.assign(new Error('Connection unavailable'), { code: 'ECONNREFUSED' });

  await assert.rejects(
    assertMigrations({
      query: async () => {
        throw unavailable;
      },
    }),
    (error) => error === unavailable
  );
});

test('Startup diagnostics identify the stage without exposing driver secrets', () => {
  const secret = 'private-password-and-key';
  const error = Object.assign(new Error(`postgresql://user:${secret}@localhost/database`), {
    original: { code: '28P01' },
  });

  assert.match(startupFailure('postgres', error), /PostgreSQL authentication failed/);
  assert.match(startupFailure('ratings', { original: { code: '42703' } }), /db:migrate/);

  for (const stage of [
    'auth',
    'mfa',
    'postgres',
    'migrations',
    'storage',
    'mongo',
    'ratings',
    'recordings',
    'http',
    'unknown',
  ]) {
    assert(!startupFailure(stage, error).includes(secret));
    assert(!startupFailure(stage, new Error(secret)).includes(secret));
  }
});
