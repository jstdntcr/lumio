import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';

export default function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="page">
      <PageHeader
        title={t('Страница не найдена')}
        description={t('Возможно, адрес изменился. Вернитесь на главную и продолжите оттуда.')}
      />
      <Button asChild>
        <Link to="/">{t('На главную')}</Link>
      </Button>
    </div>
  );
}
