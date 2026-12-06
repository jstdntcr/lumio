import { Form } from '@/components/ui/form';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { authTransport } from '@/api/transport';
import { useSession } from './store';
import { verifyMfa, cancelMfa, clearRecoveryCodes } from './session';
import { authError } from './messages';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/states';

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useTranslation();

  function download() {
    const url = URL.createObjectURL(
      new Blob([`Lumio\n\n${codes.join('\n')}\n`], {
        type: 'text/plain;charset=utf-8',
      })
    );
    const link = document.createElement('a');

    link.href = url;
    link.download = 'lumio-recovery-codes.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="space-y-5">
      <PageHeader title={t('auth.backupTitle')} description={t('auth.backupDescription')} />
      <ul className="grid gap-2 rounded-xl bg-background p-5 sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code} className="font-mono text-sm select-all">
            {code}
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="w-full" onClick={download}>
        {t('auth.downloadCodes')}
      </Button>
      <Button className="w-full" onClick={onDone}>
        {t('auth.savedCodes')}
      </Button>
    </section>
  );
}

export function MfaFlow({ destination }: { destination: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const challenge = useSession((s) => s.mfaChallenge);
  const pending = useSession((s) => s.authAction);
  const [setup, setSetup] = useState<{ secret: string; qrCode: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [recovery, setRecovery] = useState(false);
  const [loading, setLoading] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;

    setCode('');
    setError(null);
    setSetup(null);
    setRecovery(false);

    if (!challenge?.setupRequired) return;

    setLoading(true);
    authTransport
      .post<{ secret: string; qrCode: string }>('/auth/mfa/setup', {
        challengeToken: challenge.challengeToken,
      })
      .then(({ data }) => {
        if (active) setSetup(data);
      })
      .catch((error) => {
        if (active) setError(error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [challenge?.challengeToken, challenge?.setupRequired]);

  if (!challenge) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (lock.current || !challenge) return;

    lock.current = true;
    setError(null);

    try {
      const result = await verifyMfa(challenge.challengeToken, code.trim(), recovery);

      if (!('mfaRequired' in result) && !result.recoveryCodes?.length)
        navigate(destination, { replace: true });
    } catch (error) {
      setError(error);
    } finally {
      lock.current = false;
    }
  }

  return (
    <section className="space-y-5">
      <PageHeader
        title={t(
          challenge.setupRequired
            ? 'auth.setupTitle'
            : recovery
              ? 'auth.recoverTitle'
              : 'auth.codeTitle'
        )}
        description={t(
          challenge.setupRequired
            ? 'auth.setupDescription'
            : recovery
              ? 'auth.recoverDescription'
              : 'auth.codeDescription'
        )}
      />
      {challenge.setupRequired && (
        <>
          {loading ? (
            <p role="status">{t('Загрузка…')}</p>
          ) : setup ? (
            <div className="space-y-4">
              <img
                src={setup.qrCode}
                width="240"
                height="240"
                alt={t('auth.qrAlt')}
                className="mx-auto rounded-xl bg-white p-2"
              />
              <p className="text-sm text-muted-foreground">{t('auth.manualSecret')}</p>
              <p className="break-all rounded-xl bg-background p-3 font-mono text-sm select-all">
                {setup.secret}
              </p>
            </div>
          ) : null}
        </>
      )}
      <Form className="space-y-4" onSubmit={submit} aria-busy={pending}>
        <div className="field">
          <label className="label" htmlFor="auth-code">
            {t(recovery ? 'auth.backupCode' : 'auth.authenticatorCode')}
          </label>
          <Input
            id="auth-code"
            required
            inputMode={recovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            maxLength={recovery ? 24 : 6}
            pattern={recovery ? '[a-fA-F0-9 -]{16,24}' : '[0-9]{6}'}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={pending || loading}
          />
        </div>
        {error !== null && (
          <p role="alert" className="text-destructive">
            {authError(error, 'mfa')}
          </p>
        )}
        <Button
          type="submit"
          className="w-full"
          disabled={pending || loading || (challenge.setupRequired && !setup)}
        >
          {t(pending ? 'auth.checking' : recovery ? 'auth.recover' : 'auth.confirm')}
        </Button>
      </Form>
      {!challenge.setupRequired && (
        <Button
          variant="ghost"
          disabled={pending}
          onClick={() => {
            setRecovery((value) => !value);
            setCode('');
            setError(null);
          }}
        >
          {t(recovery ? 'auth.useAuthenticator' : 'auth.useRecovery')}
        </Button>
      )}
      <Button variant="secondary" className="w-full" disabled={pending} onClick={cancelMfa}>
        {t('auth.backToLogin')}
      </Button>
    </section>
  );
}

export function SavedRecovery({ destination }: { destination: string }) {
  const codes = useSession((s) => s.recoveryCodes);
  const navigate = useNavigate();

  return codes ? (
    <RecoveryCodes
      codes={codes}
      onDone={() => {
        clearRecoveryCodes();
        navigate(destination, { replace: true });
      }}
    />
  ) : null;
}
