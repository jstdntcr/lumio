'use strict';

const { EventEmitter } = require('node:events');
const events = new EventEmitter();
// Realtime delivery must never roll back a persisted HTTP operation.
exports.publish = async (type, data) =>
  Promise.allSettled(
    events.listeners(type).map((listener) => Promise.resolve().then(() => listener(data)))
  );

exports.subscribe = (type, listener) => {
  events.on(type, listener);

  return () => events.off(type, listener);
};
