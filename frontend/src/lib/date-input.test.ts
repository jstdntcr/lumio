import { describe, expect, it } from 'vitest';
import { dateFormat, displayDate, parseDate, maskDate, maskTime, validTime } from './date-input';

describe('localized date entry', () => {
  it('uses explicit local formats and accepts an ISO paste without changing the date', () => {
    expect(dateFormat('be')).toBe('dmy');
    expect(dateFormat('en')).toBe('mdy');
    expect(displayDate('2026-12-03', 'dmy')).toBe('03.12.2026');
    expect(displayDate('2026-12-03', 'mdy')).toBe('12/03/2026');
    expect(parseDate('03.12.2026', 'dmy')).toBe('2026-12-03');
    expect(parseDate('12/03/2026', 'mdy')).toBe('2026-12-03');
    expect(maskDate('2026-12-03', 'dmy')).toBe('03.12.2026');
  });
  it('rejects impossible dates, six-digit years and invalid time values', () => {
    for (const value of ['31.02.2026', '29.02.1900', '12.13.2026', '22.02.222222'])
      expect(parseDate(value, 'dmy')).toBe('');
    expect(parseDate('29.02.2028', 'dmy')).toBe('2028-02-29');
    for (const value of ['24:00', '12:60', '03:00 PM']) expect(validTime(value)).toBe(false);
    expect(validTime('15:00')).toBe(true);
  });
  it('keeps partially typed values editable, including backspace at a separator', () => {
    expect(maskDate('03122026', 'dmy')).toBe('03.12.2026');
    expect(maskDate('03.12.', 'dmy')).toBe('03.12');
    expect(maskTime('1500')).toBe('15:00');
    expect(maskTime('15:')).toBe('15');
  });
});
