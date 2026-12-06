'use strict';

module.exports = () => {
  const secret = process.env.JWT_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  if (
    !secret ||
    !refreshSecret ||
    secret.length < 32 ||
    refreshSecret.length < 32 ||
    secret === refreshSecret ||
    /change_me|another_long/.test(secret + refreshSecret)
  ) {
    throw new Error(
      'Set distinct JWT_SECRET and JWT_REFRESH_SECRET (at least 32 random characters each)'
    );
  }

  const accessTTL = process.env.JWT_EXPIRES_IN || '15m';
  const refreshTTL = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

  if (![accessTTL, refreshTTL].every((value) => /^[1-9]\d*[smhd]$/.test(value)))
    throw new Error('JWT expiry must be a positive duration such as 15m or 7d');

  return { secret, refreshSecret, accessTTL, refreshTTL };
};
