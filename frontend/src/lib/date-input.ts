export function dateFormat(locale: string) {
  return locale === 'en' ? 'mdy' : 'dmy';
}
export function displayDate(iso: string, format: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [year, month, day] = iso.split('-');
  return format === 'mdy' ? `${month}/${day}/${year}` : `${day}.${month}.${year}`;
}
export function parseDate(value: string, format: string) {
  const parts = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split('-')
    : /^\d{2}[./]\d{2}[./]\d{4}$/.test(value)
      ? format === 'mdy'
        ? [value.slice(6), value.slice(0, 2), value.slice(3, 5)]
        : [value.slice(6), value.slice(3, 5), value.slice(0, 2)]
      : [];
  if (parts.length !== 3) return '';
  const [year, month, day] = parts.map(Number);
  if (
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate()
  )
    return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function maskDate(value: string, format: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return displayDate(value, format);
  const digits = value.replace(/\D/g, '').slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)]
    .filter(Boolean)
    .join(format === 'mdy' ? '/' : '.');
}
export const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
export function maskTime(value: string) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  return [digits.slice(0, 2), digits.slice(2, 4)].filter(Boolean).join(':');
}
