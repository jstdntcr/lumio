import { create } from 'zustand';
import type { Currency, Locale, User } from '@/api/types';
import { api } from '@/api/client';
import { useSession } from '@/features/auth/store';
import i18n, { detectLocale, readPreference, writePreference } from './index';

export const currencies: Currency[] = ['BYN', 'USD', 'RUB', 'EUR'];

type Preferences = { locale: Locale; currency: Currency };

const savedCurrency = readPreference('lumio_currency');

export const usePreferences = create<Preferences & { pending: boolean; error: unknown }>(() => ({
  locale: detectLocale(),
  currency: currencies.includes(savedCurrency as Currency) ? (savedCurrency as Currency) : 'BYN',
  pending: false,
  error: null,
}));

function apply(preferences: Preferences) {
  usePreferences.setState(preferences);
  void i18n.changeLanguage(preferences.locale);
  writePreference('lumio_locale', preferences.locale);
  writePreference('lumio_currency', preferences.currency);
}

function adoptUser() {
  const { user, status } = useSession.getState();

  if (status === 'authenticated' && user) apply({ locale: user.locale, currency: user.currency });
}
// A refresh and a new login both adopt the account's saved preferences.
useSession.subscribe((state, previous) => {
  if (
    !usePreferences.getState().pending &&
    (state.user?.id !== previous.user?.id ||
      state.user?.locale !== previous.user?.locale ||
      state.user?.currency !== previous.user?.currency)
  )
    adoptUser();
});

adoptUser();

export async function changePreferences(patch: Partial<Preferences>) {
  const current = usePreferences.getState();
  const session = useSession.getState();

  if (current.pending || session.authAction || session.status === 'loading') return;

  const before = { locale: current.locale, currency: current.currency };
  const next = { ...before, ...patch };

  if (!['ru', 'en', 'be'].includes(next.locale) || !currencies.includes(next.currency)) return;

  usePreferences.setState({ pending: true, error: null });
  apply(next);

  try {
    if (session.status === 'authenticated' && session.user) {
      const { data } = await api.patch<User>('/profile', patch);

      if (
        useSession.getState().epoch === session.epoch &&
        useSession.getState().user?.id === session.user.id
      )
        useSession.setState({ user: data });
    }
  } catch (error) {
    if (useSession.getState().epoch === session.epoch) {
      apply(before);
      usePreferences.setState({ error });
    }
  } finally {
    usePreferences.setState({ pending: false });
    adoptUser();
  }
}
