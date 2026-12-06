import { describe, it, expect } from 'vitest';
import { catalogState, priceInBYN, updateCatalog } from './filters';
import { demoRates } from '@/i18n/money';
import { localDateTime } from '@/features/tutors/booking-dialog';

describe('catalog URL and currency boundaries', () => {
  it('keeps multiple subjects, bounds and sort across pagination and reload', () => {
    const params = new URLSearchParams(
      'subjectIds=3,1,3&city=Минск&minPrice=20&maxPrice=50&sort=hourlyRate&order=ASC&offset=12'
    );
    const state = catalogState(params);

    expect(state.ids).toEqual([1, 3]);
    expect(state.offset).toBe(12);
    expect(state.filters).toMatchObject({
      subjectIds: '1,3',
      minPrice: 20,
      maxPrice: 50,
      sort: 'hourlyRate',
      order: 'ASC',
      city: 'Минск',
    });

    const changed = updateCatalog(params, { city: 'Гродно' });

    expect(changed.has('offset')).toBe(false);
    expect(changed.get('maxPrice')).toBe('50');
  });
  it('normalizes invalid URL values and retains a zero-price filter', () => {
    const state = catalogState(
      new URLSearchParams(
        'subjectIds=1,x,-3,0&minPrice=0&maxPrice=Infinity&minRating=9&offset=-1&sort=unknown'
      )
    );

    expect(state.ids).toEqual([1]);
    expect(state.offset).toBe(0);
    expect(state.filters).toMatchObject({
      minPrice: 0,
      maxPrice: undefined,
      minRating: undefined,
      sort: 'rating',
      order: 'DESC',
    });
  });
  it('converts price input to base BYN and round-trips a displayed foreign price', () => {
    expect(priceInBYN('9', demoRates.USD)).toBe(30);
    expect(priceInBYN('8.40', demoRates.EUR)).toBe(30);
    expect(priceInBYN('900', demoRates.RUB)).toBe(30);
    expect(priceInBYN('', demoRates.USD)).toBeUndefined();
    expect(priceInBYN('-1', demoRates.USD)).toBeNaN();
  });
  it('serializes a local datetime without accidentally treating it as UTC', () => {
    const date = new Date(2028, 1, 29, 13, 25);

    expect(localDateTime(date)).toBe('2028-02-29T13:25');
    expect(new Date(localDateTime(date)).getTime()).toBe(date.getTime());
  });
});
