'use strict';

const { integer } = require('../services/input');

const { httpError: error } = require('../services/errors');

exports.ids = (body, plural, scalar, required = false) => {
  if (body[plural] !== undefined && body[scalar] !== undefined) throw error(`Use only ${plural}`);

  const raw =
    body[plural] !== undefined
      ? body[plural]
      : body[scalar] !== undefined
        ? body[scalar] === null
          ? []
          : [body[scalar]]
        : undefined;

  if (raw === undefined) {
    if (required) throw error(`${plural} is required`);

    return undefined;
  }

  if (
    !Array.isArray(raw) ||
    (required && !raw.length) ||
    raw.some((id) => !integer(id) || Number(id) < 1)
  )
    throw error(`Invalid ${plural}`);

  const ids = raw.map(Number);

  if (new Set(ids).size !== ids.length) throw error(`Duplicate ${plural}`);

  return ids;
};
