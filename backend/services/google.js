'use strict';

const { OAuth2Client } = require('google-auth-library');
const { fail } = require('./auth');

exports.client = () => {
  if (
    !process.env.GOOGLE_CLIENT_ID ||
    !process.env.GOOGLE_CLIENT_SECRET ||
    !process.env.GOOGLE_CALLBACK_URL
  )
    throw fail('Google OAuth is not configured', 503);

  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_CALLBACK_URL
  );
};

exports.exchange = async (code, verifier) => {
  const client = exports.client();

  try {
    const { tokens } = await client.getToken({ code, codeVerifier: verifier });
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    return ticket.getPayload();
  } catch {
    throw fail('Google authentication failed', 401);
  }
};
