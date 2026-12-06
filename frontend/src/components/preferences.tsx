import { errorMessage } from '@/api/client';
import { useTranslation } from 'react-i18next';
import { currencies, changePreferences, usePreferences } from '@/i18n/preferences';
import { useSession } from '@/features/auth/store';
import type { Currency, Locale } from '@/api/types';
import { Select } from './ui/select';
import { ThemeControl } from './theme-control';
import { cn } from '@/lib/utils';
import { Languages, Coins } from 'lucide-react';

export function PreferenceControls({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { locale, currency, pending, error } = usePreferences();
  const blocked = useSession((s) => s.authAction || s.status === 'loading');
  const compact = 'min-h-11 gap-2 px-3 py-2 text-sm font-semibold';

  return (
    <div className={cn(className, 'flex flex-wrap items-center gap-2')} aria-busy={pending}>
      <Select
        aria-label={t('Язык')}
        icon={<Languages aria-hidden className="size-5" />}
        value={locale}
        disabled={pending || blocked}
        onValueChange={(value) => void changePreferences({ locale: value as Locale })}
        options={[
          { value: 'ru', label: 'RU · Русский', lang: 'ru' },
          { value: 'en', label: 'EN · English', lang: 'en' },
          { value: 'be', label: 'BY · Беларуская', lang: 'be' },
        ]}
        className={compact}
      />
      <Select
        aria-label={t('Валюта')}
        icon={<Coins aria-hidden className="size-5" />}
        value={currency}
        disabled={pending || blocked}
        onValueChange={(value) => void changePreferences({ currency: value as Currency })}
        options={currencies.map((value) => ({ value, label: value }))}
        className={compact}
      />
      <ThemeControl />
      {pending && (
        <span role="status" className="col-span-full text-sm">
          {t('Сохраняем…')}
        </span>
      )}
      {error !== null && (
        <span role="alert" className="col-span-full w-full text-sm text-destructive">
          {errorMessage(error)}
        </span>
      )}
    </div>
  );
}
