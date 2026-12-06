import { useTranslation } from 'react-i18next';
import { intlLocales } from '@/i18n';
import type { Locale } from '@/api/types';
import { Button } from './ui/button';

export function Pagination({
  offset,
  limit,
  total,
  onChange,
}: {
  offset: number;
  limit: number;
  total: number;
  onChange: (offset: number) => void;
}) {
  const { t, i18n } = useTranslation();
  const number = (value: number) =>
    new Intl.NumberFormat(intlLocales[i18n.resolvedLanguage as Locale]).format(value);

  return (
    <nav
      aria-label={t('Страницы списка')}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <span className="text-sm text-muted-foreground">
        {total
          ? `${number(offset + 1)}–${number(Math.min(offset + limit, total))} ${t('из')} ${number(total)}`
          : t('Нет записей')}
      </span>
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={offset === 0}
          onClick={() => onChange(Math.max(0, offset - limit))}
        >
          {t('Назад')}
        </Button>
        <Button
          variant="secondary"
          disabled={offset + limit >= total}
          onClick={() => onChange(offset + limit)}
        >
          {t('Далее')}
        </Button>
      </div>
    </nav>
  );
}
