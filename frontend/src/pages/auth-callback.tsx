import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { completeGoogle } from '@/features/auth/session';
import { authError } from '@/features/auth/messages';
import { Card } from '@/components/ui/card';
import { LoadingState, PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';

export default function AuthCallback() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;

    void completeGoogle()
      .then((result) => {
        if (active)
          navigate('/login', {
            replace: true,
            state: { from: result.returnTo || '/dashboard' },
          });
      })
      .catch((error) => {
        if (active) setError(error);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="page max-w-2xl">
      <Card className="space-y-6">
        <PageHeader title={t('auth.googleCompleting')} />
        {error === null ? (
          <LoadingState />
        ) : (
          <>
            <p role="alert" className="text-destructive">
              {authError(error, 'google')}
            </p>
            <Button asChild>
              <Link to="/login">{t('auth.backToLogin')}</Link>
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}
