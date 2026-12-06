import { useTranslation } from 'react-i18next';
import { usePreferences } from '@/i18n/preferences';
import { formatMoney } from '@/i18n/money';

export function TutorPrice({ amount }: { amount: number | null }) {
  const { t } = useTranslation();
  const { locale, currency } = usePreferences();

  if (amount === null) return null;

  return (
    <div>
      <p className="font-semibold">
        {formatMoney(amount, currency, locale)} / {t('час')}
      </p>
      {currency !== 'BYN' && (
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Учебные курсы; суммы ориентировочные.')}
        </p>
      )}
    </div>
  );
}
