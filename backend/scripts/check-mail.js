'use strict';

require('dotenv').config();
const nodemailer = require('nodemailer');
const { configuration } = require('../services/mail');

(async () => {
  const config = configuration();
  if (!config) throw new Error('Set SMTP_HOST, SMTP_USER and SMTP_PASSWORD in backend/.env');
  const transport = nodemailer.createTransport(config);
  try {
    await transport.verify();
    console.log('SMTP TLS connection and authentication succeeded. No email was sent.');
  } finally {
    transport.close();
  }
})().catch((error) => {
  console.error(
    `SMTP check failed: ${error.code || 'CONFIGURATION'}. Check settings, app password and network access.`
  );
  process.exitCode = 1;
});
