import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck } from 'lucide-react';

export function HelpLinks() {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('help.links')} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <Link
        className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4"
        to="/help"
      >
        <BookOpenCheck aria-hidden className="size-4" />
        {t('help.title')}
      </Link>
      <Link className="inline-flex min-h-11 items-center underline underline-offset-4" to="/terms">
        {t('help.terms')}
      </Link>
      <Link
        className="inline-flex min-h-11 items-center underline underline-offset-4"
        to="/privacy"
      >
        {t('help.privacy')}
      </Link>
    </nav>
  );
}
