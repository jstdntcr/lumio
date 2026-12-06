import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api/client';
import type { User } from '@/api/types';
import { useSession } from '@/features/auth/store';
import i18n, { detectLocale, t } from './index';
import messages from './messages.json';
import { changePreferences, usePreferences } from './preferences';
import { formatMoney } from './money';
import { formatDate } from './dates';
import { dateTime } from '@/lib/utils';
const user: User = {
  id: 1,
  email: 'test@example.com',
  name: 'Test',
  avatarUrl: null,
  role: 'student',
  locale: 'ru',
  currency: 'BYN',
};

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useSession.setState({
    status: 'anonymous',
    user: null,
    accessToken: null,
    epoch: 0,
    authAction: false,
  });
  usePreferences.setState({
    locale: 'ru',
    currency: 'BYN',
    pending: false,
    error: null,
  });
  void i18n.changeLanguage('ru');
});

describe('localized preferences', () => {
  it('detects saved, regional browser and unsupported languages', () => {
    expect(detectLocale('be', 'en-US')).toBe('be');
    expect(detectLocale(null, 'en-GB')).toBe('en');
    expect(detectLocale('invalid', 'be-BY')).toBe('be');
    expect(detectLocale(null, 'de-DE')).toBe('ru');
  });
  it('provides matching dictionaries, review plurals and localized dates', () => {
    for (const locale of ['en', 'be'] as const)
      expect(Object.keys(messages[locale]).sort()).toEqual(Object.keys(messages.ru).sort());

    expect(t('reviews', { count: 1 })).toBe('1 отзыв');
    expect(t('reviews', { count: 2 })).toBe('2 отзыва');
    expect(t('reviews', { count: 5 })).toBe('5 отзывов');
    void i18n.changeLanguage('be');
    expect(t('reviews', { count: 2 })).toBe('2 водгукі');
    expect(dateTime('2026-11-22T12:00:00Z')).toContain('лістапада');
    void i18n.changeLanguage('en');
    expect(t('reviews', { count: 2 })).toBe('2 reviews');
    expect(dateTime('2026-11-22T12:00:00Z')).toContain('November');
  });
  it('formats Belarusian weekdays and year boundaries without relying on browser be-BY support', () => {
    expect(formatDate(new Date(2026, 11, 31, 15), 'date', 'be')).toBe('чацвер, 31 снежня');
    expect(formatDate(new Date(2027, 0, 1, 15), 'date', 'be')).toBe('пятніца, 1 студзеня');
    expect(formatDate(new Date(2026, 10, 24, 7, 5), 'datetime', 'be')).toBe('24 лістапада, 07:05');
  });
  it('converts a base BYN amount in all supported currencies and handles zero', () => {
    const normalized = (s: string) => s.replace(/\s/g, ' ');

    expect(normalized(formatMoney(30, 'BYN', 'en'))).toBe('BYN 30.00');
    expect(normalized(formatMoney(30, 'USD', 'en'))).toBe('USD 9.00');
    expect(normalized(formatMoney(30, 'EUR', 'en'))).toBe('EUR 8.40');
    expect(normalized(formatMoney(30, 'RUB', 'en'))).toBe('RUB 900.00');
    expect(normalized(formatMoney(0, 'USD', 'ru'))).toBe('0,00 USD');
  });
  it('persists guest choices without a server request or credentials', async () => {
    const patch = vi.spyOn(api, 'patch');

    await changePreferences({ locale: 'be', currency: 'EUR' });
    expect(patch).not.toHaveBeenCalled();
    expect(document.documentElement.lang).toBe('be');
    expect({ ...localStorage }).toEqual({
      lumio_locale: 'be',
      lumio_currency: 'EUR',
    });
  });
  it('adopts the account preferences and saves authenticated changes', async () => {
    await changePreferences({ locale: 'en', currency: 'USD' });
    useSession.setState({
      status: 'authenticated',
      user,
      accessToken: 'memory-only',
    });
    expect(usePreferences.getState()).toMatchObject({
      locale: 'ru',
      currency: 'BYN',
    });

    const patch = vi
      .spyOn(api, 'patch')
      .mockResolvedValue({ data: { ...user, locale: 'be', currency: 'EUR' } });

    await changePreferences({ locale: 'be', currency: 'EUR' });
    expect(patch).toHaveBeenCalledWith('/profile', {
      locale: 'be',
      currency: 'EUR',
    });
    expect(useSession.getState().user).toMatchObject({
      locale: 'be',
      currency: 'EUR',
    });
  });
  it('rolls back a failed save in the UI and storage', async () => {
    useSession.setState({ status: 'authenticated', user });
    vi.spyOn(api, 'patch').mockRejectedValue(new Error('Offline'));
    await changePreferences({ locale: 'en', currency: 'USD' });
    expect(usePreferences.getState()).toMatchObject({
      locale: 'ru',
      currency: 'BYN',
      pending: false,
    });
    expect(localStorage.getItem('lumio_currency')).toBe('BYN');
    expect(usePreferences.getState().error).toBeTruthy();
  });
  it('ignores an old profile response after the account changes', async () => {
    useSession.setState({ status: 'authenticated', user });

    let finish!: (value: { data: User }) => void;

    vi.spyOn(api, 'patch').mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );

    const saving = changePreferences({ locale: 'en' });

    useSession.setState({
      epoch: 1,
      user: { ...user, id: 2, locale: 'be', currency: 'EUR' },
    });
    finish({ data: { ...user, locale: 'en' } });
    await saving;
    expect(useSession.getState().user?.id).toBe(2);
    expect(usePreferences.getState()).toMatchObject({
      locale: 'be',
      currency: 'EUR',
      pending: false,
    });
  });
});
