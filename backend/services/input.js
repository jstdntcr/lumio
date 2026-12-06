'use strict';

const SQL_INTEGER_MAX = 2147483647;
const integer = (value) =>
  ['string', 'number'].includes(typeof value) &&
  /^\d+$/.test(String(value)) &&
  Number.isSafeInteger(Number(value)) &&
  Number(value) <= SQL_INTEGER_MAX;
// Date.parse normalizes impossible dates (for example February 30). Validate
// calendar components before accepting a timestamp, including explicit offsets.
function timestamp(value) {
  if (typeof value !== 'string') return false;

  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(
      value
    );

  if (!match) return false;

  const [, y, m, d, h, minute, seconds] = match;
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);

  if (
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    Number(h) > 23 ||
    Number(minute) > 59 ||
    Number(seconds || 0) > 59
  )
    return false;

  const end = new Date(0);

  end.setUTCFullYear(year, month, 0);

  return day <= end.getUTCDate() && Number.isFinite(Date.parse(value));
}

const phone = (value) =>
  value === null ||
  value === '' ||
  (typeof value === 'string' && /^\+?(?:[0-9][ ()-]*){7,15}$/.test(value.trim()));
const futureTime = (value) => {
  if (value instanceof Date && Number.isFinite(value.getTime())) value = value.toISOString();
  return (
    timestamp(value) &&
    Date.parse(value) > Date.now() &&
    Date.parse(value) <= Date.now() + 366 * 86400000
  );
};

module.exports = { SQL_INTEGER_MAX, integer, timestamp, phone, futureTime };
