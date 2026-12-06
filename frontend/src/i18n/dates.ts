import type { Locale } from '@/api/types';
import i18n, { intlLocales } from './index';
const months = [
  'студзеня',
  'лютага',
  'сакавіка',
  'красавіка',
  'мая',
  'чэрвеня',
  'ліпеня',
  'жніўня',
  'верасня',
  'кастрычніка',
  'лістапада',
  'снежня',
];
const weekdays = ['нядзеля', 'панядзелак', 'аўторак', 'серада', 'чацвер', 'пятніца', 'субота'];
/** Keep browser-local dates/times, including when Chromium lacks Belarusian ICU data. */
export function formatDate(
  value: Date | string,
  kind: 'date' | 'datetime' | 'time',
  locale: Locale = (i18n.resolvedLanguage as Locale) || 'ru'
) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid time value');

  if (kind === 'time')
    return new Intl.DateTimeFormat(locale === 'be' ? 'ru-RU' : intlLocales[locale], {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);

  if (locale === 'be') {
    const day = `${date.getDate()} ${months[date.getMonth()]}`;

    if (kind === 'date') return `${weekdays[date.getDay()]}, ${day}`;

    const time = new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);

    return `${day}, ${time}`;
  }

  return new Intl.DateTimeFormat(
    intlLocales[locale],
    kind === 'date'
      ? { weekday: 'long', day: 'numeric', month: 'long' }
      : { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }
  ).format(date);
}
