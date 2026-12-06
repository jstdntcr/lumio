'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createTransport, family } = require('../services/groqTransport');

test('Groq transport pins IPv6 for every request and pool reuse, regardless of global DNS preference', async () => {
  const dns = require('node:dns');
  const priorOrder = dns.getDefaultResultOrder();
  const prior = process.env.AI_IP_FAMILY;
  const requests = [];
  const agents = [];
  const transport = createTransport({
    createAgent: (options) => {
      const agent = {
        options,
        closed: false,
        close: async () => {
          agent.closed = true;
        },
      };

      agents.push(agent);

      return agent;
    },
    fetchImpl: async (url, options) => {
      requests.push({ url, options });

      return new Response('{}');
    },
  });

  try {
    dns.setDefaultResultOrder('ipv4first');
    process.env.AI_IP_FAMILY = '6';

    const headers = { Authorization: 'Bearer test-token' };
    const signal = new AbortController().signal;
    const body = new FormData();

    body.set('file', new Blob(['audio']), 'lesson.webm');
    await transport('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers,
      body,
      signal,
    });
    await transport('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      body: '{}',
    });
    assert.equal(agents.length, 1);
    assert.deepEqual(agents[0].options, {
      connect: { family: 6 },
      autoSelectFamily: false,
    });
    assert.equal(requests[0].options.dispatcher, requests[1].options.dispatcher);
    assert.equal(requests[0].options.body, body);
    assert.equal(requests[0].options.signal, signal);
    assert.equal(requests[0].options.headers, headers);
    assert.equal(dns.getDefaultResultOrder(), 'ipv4first');
    process.env.AI_IP_FAMILY = '4';
    await transport('https://api.groq.com/openai/v1/models');
    assert.deepEqual(agents[1].options, {
      connect: { family: 4 },
      autoSelectFamily: false,
    });
    process.env.AI_IP_FAMILY = 'auto';
    await transport('https://api.groq.com/openai/v1/models');
    assert(!('dispatcher' in requests.at(-1).options));
    assert.equal(agents.length, 2);
    process.env.AI_IP_FAMILY = 'invalid';
    assert.throws(family, { code: 'AI_INVALID_NETWORK_CONFIGURATION' });
    assert.throws(() => transport('https://api.groq.com/openai/v1/models'), {
      code: 'AI_INVALID_NETWORK_CONFIGURATION',
    });
    assert.equal(requests.length, 4);
  } finally {
    await transport.close();
    assert(agents.every((agent) => agent.closed));
    dns.setDefaultResultOrder(priorOrder);

    if (prior === undefined) delete process.env.AI_IP_FAMILY;
    else process.env.AI_IP_FAMILY = prior;
  }
});
