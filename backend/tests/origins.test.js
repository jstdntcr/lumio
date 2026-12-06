'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isAllowedOrigin } = require('../config/origins');
const cookies = require('../services/cookies');

test('Origin policy permits local aliases only in development and keeps production strict', () => {
  const previous = {
    NODE_ENV: process.env.NODE_ENV,
    CLIENT_URL: process.env.CLIENT_URL,
  };

  try {
    process.env.NODE_ENV = 'development';
    process.env.CLIENT_URL = 'http://localhost:5173';

    for (const origin of ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://[::1]:5173']) {
      assert(isAllowedOrigin(origin));

      let passed = false;

      cookies.origin(
        {
          headers: { origin, 'sec-fetch-site': 'same-origin' },
          is: () => true,
        },
        {},
        () => {
          passed = true;
        }
      );
      assert(passed);
    }

    for (const origin of [
      'http://127.0.0.1:5174',
      'https://localhost:5173',
      'http://localhost.evil.example:5173',
      'http://192.168.1.2:5173',
      'null',
    ])
      assert(!isAllowedOrigin(origin));

    let rejected = false;

    cookies.origin(
      {
        headers: {
          origin: 'http://127.0.0.1:5173',
          'sec-fetch-site': 'cross-site',
        },
        is: () => true,
      },
      {
        status(code) {
          assert.equal(code, 403);

          return this;
        },
        json() {
          rejected = true;
        },
      },
      () => assert.fail('Cross-site request passed')
    );
    assert(rejected);
    process.env.NODE_ENV = 'production';
    assert(isAllowedOrigin('http://localhost:5173'));
    assert(!isAllowedOrigin('http://127.0.0.1:5173'));
    process.env.NODE_ENV = 'development';
    process.env.CLIENT_URL = 'https://lumio.example';
    assert(!isAllowedOrigin('http://localhost:5173'));
    assert(isAllowedOrigin('https://lumio.example'));
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
