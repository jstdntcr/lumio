'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const dns = require('node:dns');
const configure = require('../config/network');

test('Network address preference is opt-in, configurable and validated', () => {
  const previous = process.env.NODE_DNS_RESULT_ORDER;
  const order = dns.getDefaultResultOrder();

  try {
    delete process.env.NODE_DNS_RESULT_ORDER;
    configure();
    assert.equal(dns.getDefaultResultOrder(), 'verbatim');

    for (const value of ['ipv6first', 'ipv4first', 'verbatim']) {
      process.env.NODE_DNS_RESULT_ORDER = value;
      configure();
      assert.equal(dns.getDefaultResultOrder(), value);
    }

    process.env.NODE_DNS_RESULT_ORDER = 'bad';
    assert.throws(configure, /Invalid NODE_DNS_RESULT_ORDER/);
    assert.equal(dns.getDefaultResultOrder(), 'verbatim');
  } finally {
    dns.setDefaultResultOrder(order);

    if (previous === undefined) delete process.env.NODE_DNS_RESULT_ORDER;
    else process.env.NODE_DNS_RESULT_ORDER = previous;
  }
});
