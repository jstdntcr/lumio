import { errorMessage } from '@/api/client';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { currencies, changePreferences, usePreferences } from '@/i18n/preferences';
import { useSession } from '@/features/auth/store';
import type { Currency, Locale } from '@/api/types';
export function PreferenceControls(){
  const {t}=useTranslation();const {locale,currency,pending,error}=usePreferences();
  const blocked=useSession(s=>s.authAction||s.status==='loading');
  const selectClass='min-h-11 appearance-none rounded-full border border-border bg-background py-2 pr-8 pl-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60';
  return <div className="flex flex-wrap items-center gap-2" aria-busy={pending}>
    <label className="relative"><span className="sr-only">{t('Язык')}</span><select className={selectClass} aria-label={t('Язык')} value={locale} disabled={pending||blocked} onChange={e=>void changePreferences({locale:e.target.value as Locale})}>
      <option value="ru" lang="ru">RU · Русский</option><option value="en" lang="en">EN · English</option><option value="be" lang="be">BY · Беларуская</option>
    </select><ChevronDown aria-hidden className="pointer-events-none absolute top-3.5 right-2 size-4"/></label>
    <label className="relative"><span className="sr-only">{t('Валюта')}</span><select className={selectClass} aria-label={t('Валюта')} value={currency} disabled={pending||blocked} onChange={e=>void changePreferences({currency:e.target.value as Currency})}>{currencies.map(c=><option key={c}>{c}</option>)}</select><ChevronDown aria-hidden className="pointer-events-none absolute top-3.5 right-2 size-4"/></label>
    {pending&&<span role="status" className="text-sm">{t('Сохраняем…')}</span>}
    {error!==null&&<span role="alert" className="w-full text-sm text-destructive">{errorMessage(error)}</span>}
  </div>;
}
