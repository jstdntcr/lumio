import { Form } from '@/components/ui/form';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/client';
import { useSession } from './store';
import { authError } from './messages';
import { RecoveryCodes } from './mfa-flow';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function SecurityPanel() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!user || !['admin', 'tutor'].includes(user.role)) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (pending) return;

    const epoch = useSession.getState().epoch;

    setPending(true);
    setError(null);

    try {
      const { data } = await api.post<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', {
        code,
      });

      if (useSession.getState().epoch === epoch) {
        setCodes(data.recoveryCodes);
        setCode('');
      }
    } catch (error) {
      if (useSession.getState().epoch === epoch) setError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="space-y-5">
      {codes ? (
        <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />
      ) : (
        <>
          <h2 className="section-title">{t('auth.security')}</h2>
          <p>{t('auth.mfaMandatory')}</p>
          <p className="text-sm text-muted-foreground">{t('auth.regenerateHint')}</p>
          <Form onSubmit={submit} className="space-y-4">
            <label className="field">
              <span className="label">{t('auth.authenticatorCode')}</span>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                pattern="[0-9]{6}"
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                disabled={pending}
              />
            </label>
            {error !== null && (
              <p role="alert" className="text-destructive">
                {authError(error, 'mfa')}
              </p>
            )}
            <Button variant="secondary" type="submit" disabled={pending}>
              {t(pending ? 'auth.checking' : 'auth.regenerateCodes')}
            </Button>
          </Form>
        </>
      )}
    </Card>
  );
}
