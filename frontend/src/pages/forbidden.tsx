import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';

export default function ForbiddenPage() {
  const { t } = useTranslation();

  return (
    <div className="page">
      <PageHeader
        title={t('Нет доступа')}
        description={t('Этот раздел недоступен для вашей роли.')}
      />
      <Button asChild>
        <Link to="/dashboard">{t('В свой кабинет')}</Link>
      </Button>
    </div>
  );
}
