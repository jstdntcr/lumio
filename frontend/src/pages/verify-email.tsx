import { useEffect, useState, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/client';
import { PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { MfaFlow, SavedRecovery } from '@/features/auth/mfa-flow';
import { confirmRegistration } from '@/features/auth/session';
import { useSession } from '@/features/auth/store';

const destination = '/dashboard';

export default function VerifyEmailPage() {
  const { t } = useTranslation();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const mfaChallenge = useSession((state) => state.mfaChallenge);
  const recoveryCodes = useSession((state) => state.recoveryCodes);
  const [token] = useState(() => new URLSearchParams(hash.slice(1)).get('token') || '');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(!token);

  useEffect(() => {
    if (hash) navigate({ hash: '' }, { replace: true });
  }, [hash, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setError('');
    setPending(true);
    try {
      const result = await confirmRegistration(token, password);
      setPassword('');
      if (!('mfaRequired' in result)) navigate(destination, { replace: true });
    } catch (issue) {
      const status = isAxiosError(issue) ? issue.response?.status : undefined;
      if (status === 400) setExpired(true);
      else if (status === 422) setError(t('auth.verificationPasswordWrong'));
      else if (status === 409) setError(t('auth.emailExists'));
      else setError(errorMessage(issue));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page max-w-2xl">
      <Card className="space-y-5">
        {recoveryCodes ? (
          <SavedRecovery destination={destination} />
        ) : mfaChallenge ? (
          <MfaFlow destination={destination} />
        ) : (
          <>
            <PageHeader title={t('auth.confirmEmail')} />
            {expired ? (
              <>
                <p role="alert">{t('auth.verificationExpired')}</p>
                <Button asChild>
                  <Link to="/register">{t('auth.registerTitle')}</Link>
                </Button>
              </>
            ) : (
              <Form onSubmit={submit} className="space-y-4" aria-busy={pending}>
                <p>{t('auth.verificationPasswordHint')}</p>
                <div className="field">
                  <label htmlFor="verification-password" className="label">
                    {t('Пароль')}
                  </label>
                  <Input
                    id="verification-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    required
                    disabled={pending}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </div>
                {error && (
                  <p role="alert" className="text-destructive">
                    {error}
                  </p>
                )}
                <Button type="submit" disabled={pending}>
                  {t('auth.confirmEmail')}
                </Button>
              </Form>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
