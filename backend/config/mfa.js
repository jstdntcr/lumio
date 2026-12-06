'use strict';

const roles = Object.freeze(['admin', 'tutor']);
const required = (role) => roles.includes(role);

function encryptionKey() {
  if (!/^[a-f\d]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || ''))
    throw Object.assign(new Error('Set MFA_ENCRYPTION_KEY to 32 random bytes in hex'), {
      status: 503,
    });

  if (
    [process.env.JWT_SECRET, process.env.JWT_REFRESH_SECRET].includes(
      process.env.MFA_ENCRYPTION_KEY
    )
  )
    throw Object.assign(new Error('Use a distinct MFA encryption key'), {
      status: 503,
    });

  return Buffer.from(process.env.MFA_ENCRYPTION_KEY, 'hex');
}

module.exports = { roles, required, encryptionKey };
