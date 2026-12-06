import { Form } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { Slider } from '@/components/ui/slider';
import { Select } from '@/components/ui/select';
import { CityInput } from '@/components/ui/city-input';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Subject, TutorFilters, TutorOptions } from '@/api/types';
import { usePreferences } from '@/i18n/preferences';
import { intlLocales } from '@/i18n';
import { demoRates, formatMoney } from '@/i18n/money';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { priceInBYN } from './filters';

export function FilterPanel({
  subjects,
  options,
  filters,
  selected,
  onChange,
  onReset,
}: {
  subjects: Subject[];
  options?: TutorOptions;
  filters: TutorFilters;
  selected: number[];
  onChange: (patch: Record<string, string | undefined>) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const { locale, currency } = usePreferences();
  const rate = demoRates[currency];
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    setMin(filters.minPrice === undefined ? '' : (filters.minPrice * rate).toFixed(2));
    setMax(filters.maxPrice === undefined ? '' : (filters.maxPrice * rate).toFixed(2));
    setError(false);
  }, [filters.minPrice, filters.maxPrice, rate]);

  function prices(event: FormEvent) {
    event.preventDefault();

    const lo = priceInBYN(min, rate);
    const hi = priceInBYN(max, rate);

    if (
      (lo !== undefined && (!Number.isFinite(lo) || lo > Number.MAX_SAFE_INTEGER)) ||
      (hi !== undefined && (!Number.isFinite(hi) || hi > Number.MAX_SAFE_INTEGER)) ||
      (lo !== undefined && hi !== undefined && lo > hi)
    ) {
      setError(true);

      return;
    }

    setError(false);
    onChange({
      minPrice: lo === undefined ? undefined : String(lo),
      maxPrice: hi === undefined ? undefined : String(hi),
    });
  }

  const ceiling = Math.max(1, options?.maxHourlyRate || 1);

  return (
    <div className="space-y-6">
      <fieldset className="space-y-3">
        <legend className="mb-3 font-semibold">{t('catalog.subjects')}</legend>
        <div className="grid max-h-64 gap-2 overflow-y-auto">
          {subjects.map((subject) => (
            <label
              key={subject.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 transition-colors hover:bg-background/60 has-checked:bg-background/60"
            >
              <Checkbox
                checked={selected.includes(subject.id)}
                onChange={(e) => {
                  const ids = e.target.checked
                    ? [...selected, subject.id]
                    : selected.filter((id) => id !== subject.id);

                  ids.sort((a, b) => a - b);
                  onChange({
                    subjectId: ids.length === 1 ? String(ids[0]) : undefined,
                    subjectIds: ids.length > 1 ? ids.join(',') : undefined,
                  });
                }}
              />
              <span className="break-words">{subject.name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label className="label" htmlFor={`${uid}-city`}>
          {t('landing.search.city')}
        </label>
        <CityInput
          id={`${uid}-city`}
          placeholder={t('landing.search.anyCity')}
          value={filters.city || ''}
          cities={options?.cities || []}
          onValueChange={(value) => onChange({ city: value || undefined })}
        />
      </div>
      <Form onSubmit={prices} className="space-y-3">
        <p className="font-semibold">{t('catalog.price', { currency })}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3">
          <div className="field">
            <label className="label" htmlFor={`${uid}-min`}>
              {t('catalog.from')}
            </label>
            <Input
              id={`${uid}-min`}
              type="number"
              min="0"
              step="0.01"
              value={min}
              onChange={(e) => setMin(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor={`${uid}-max`}>
              {t('catalog.to')}
            </label>
            <Input
              id={`${uid}-max`}
              type="number"
              min="0"
              step="0.01"
              value={max}
              onChange={(e) => setMax(e.target.value)}
            />
          </div>
        </div>
        {options && options.maxHourlyRate > 0 && (
          <label className="grid gap-2 text-sm">
            {t('catalog.maximum')}:{' '}
            {formatMoney(max === '' ? ceiling : Number(max) / rate, currency, locale)}
            <Slider
              aria-label={t('catalog.maximum')}
              min={0}
              max={ceiling}
              step="1"
              value={Math.min(ceiling, Math.max(0, max === '' ? ceiling : Number(max) / rate))}
              onChange={(e) => setMax((Number(e.target.value) * rate).toFixed(2))}
            />
          </label>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {t('catalog.priceError')}
          </p>
        )}
        <Button type="submit" size="sm" variant="secondary" className="w-full">
          {t('catalog.applyPrice')}
        </Button>
      </Form>
      <div className="field">
        <label className="label" htmlFor={`${uid}-rating`}>
          {t('catalog.minRating')}
        </label>
        <Select
          id={`${uid}-rating`}
          value={String(filters.minRating || '')}
          onValueChange={(value) => onChange({ minRating: value || undefined })}
          options={[
            { value: '', label: t('catalog.anyRating') },
            ...[3, 4, 4.5].map((rating) => ({
              value: String(rating),
              label: `${new Intl.NumberFormat(intlLocales[locale]).format(rating)}+`,
            })),
          ]}
          className="w-full"
        />
      </div>
      <Button variant="secondary" className="w-full" onClick={onReset}>
        {t('catalog.reset')}
      </Button>
    </div>
  );
}
