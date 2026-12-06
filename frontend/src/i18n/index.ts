import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import messages from './messages.json';
import type { Locale } from '@/api/types';

export const locales: Locale[] = ['ru', 'en', 'be'];
// Chromium can omit Belarusian number data too; Russian uses the same decimal/group separators.
export const intlLocales = {
  ru: 'ru-RU',
  en: 'en-US',
  be: Intl.NumberFormat.supportedLocalesOf(['be-BY']).length ? 'be-BY' : 'ru-RU',
} as const;

export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage may be blocked by the browser. */
  }
}

export function detectLocale(
  saved = readPreference('lumio_locale'),
  browser = navigator.language
): Locale {
  if (locales.includes(saved as Locale)) return saved as Locale;

  const language = browser.toLowerCase().split(/[-_]/)[0];

  return locales.includes(language as Locale) ? (language as Locale) : 'ru';
}

void i18n.use(initReactI18next).init({
  lng: detectLocale(),
  fallbackLng: 'ru',
  supportedLngs: locales,
  resources: Object.fromEntries(
    Object.entries(messages).map(([key, translation]) => [key, { translation }])
  ),
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  initAsync: false,
});

i18n.services.formatter?.add('number', (value, lng, options) => {
  const locale = locales.includes(lng as Locale) ? (lng as Locale) : 'ru';

  return new Intl.NumberFormat(intlLocales[locale], options).format(value);
});

function updateDocument() {
  document.documentElement.lang = i18n.resolvedLanguage || 'ru';
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      i18n.t(
        'Находите преподавателей, следите за расписанием и возвращайтесь к учебным материалам в удобное время.'
      )
    );
}

i18n.on('languageChanged', updateDocument);

updateDocument();

export const t: typeof i18n.t = i18n.t.bind(i18n);

export default i18n;
