import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function Brand() {
  const { t } = useTranslation();

  return (
    <Link
      to="/"
      className="inline-flex min-h-11 items-center gap-3 font-serif text-2xl font-extrabold"
      aria-label={t('Lumio — главная')}
    >
      <span aria-hidden className="size-5 rounded-full bg-primary" />
      Lumio
    </Link>
  );
}
