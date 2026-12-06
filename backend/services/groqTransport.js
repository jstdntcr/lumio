'use strict';

const { Agent, fetch } = require('undici');

function family() {
  const value = process.env.AI_IP_FAMILY || 'auto';

  if (!['auto', '4', '6'].includes(value))
    throw Object.assign(Error('AI_INVALID_NETWORK_CONFIGURATION'), {
      code: 'AI_INVALID_NETWORK_CONFIGURATION',
    });

  return value === 'auto' ? 0 : Number(value);
}
// Dedicated pools prevent a process-wide DNS preference or an existing IPv4
// connection from changing the route selected explicitly for Groq.
function createTransport({
  fetchImpl = fetch,
  createAgent = (options) => new Agent(options),
} = {}) {
  const agents = new Map();
  const send = (url, options = {}) => {
    const selected = family();

    if (!selected) return fetchImpl(url, options);

    if (!agents.has(selected))
      agents.set(selected, createAgent({ connect: { family: selected }, autoSelectFamily: false }));

    return fetchImpl(url, { ...options, dispatcher: agents.get(selected) });
  };

  send.close = async () => {
    await Promise.all([...agents.values()].map((agent) => agent.close()));
    agents.clear();
  };

  return send;
}

const transport = createTransport();

module.exports = {
  family,
  createTransport,
  fetch: (...args) => transport(...args),
  close: () => transport.close(),
};
