'use strict';

const mfa = require('../services/mfa');
const cookies = require('../services/cookies');
const run = require('../middleware/asyncHandler');

exports.setup = run(async (req, res) => res.json(await mfa.setup(req.body.challengeToken)));

exports.verify = run(async (req, res) =>
  cookies.send(res, await mfa.verify(req.body.challengeToken, req.body.code))
);

exports.recover = run(async (req, res) => {
  const result = await mfa.recover(req.body.challengeToken, req.body.code);

  cookies.clear(res, 'lumio_refresh');
  res.json(result);
});

exports.regenerate = run(async (req, res) =>
  res.json(await mfa.regenerate(req.user.id, req.body.code))
);
