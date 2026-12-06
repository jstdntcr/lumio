'use strict';

const dns = require('node:dns');
// Set before opening connections. This changes address preference, not VPN routing.
module.exports = () => {
  const order = process.env.NODE_DNS_RESULT_ORDER || 'verbatim';

  if (!['verbatim', 'ipv4first', 'ipv6first'].includes(order))
    throw Error('Invalid NODE_DNS_RESULT_ORDER');

  dns.setDefaultResultOrder(order);
};
