import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Presentation, Users } from 'lucide-react';
import type { Registration } from '@/api/types';
import { resources } from '@/api/resources';
import { useSession } from '@/features/auth/store';
import { register } from '@/features/auth/session';
import { safeReturnPath } from '@/features/auth/guard';
import { authError } from '@/features/auth/messages';
import { MfaFlow, SavedRecovery } from '@/features/auth/mfa-flow';
import { GoogleButton } from '@/features/auth/google-button';
import { usePreferences } from '@/i18n/preferences';
import { PageHeader, ErrorState, LoadingState } from '@/components/states';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { CityInput } from '@/components/ui/city-input';

export default function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = safeReturnPath((location.state as { from?: unknown } | null)?.from);
  const { status, mfaChallenge, recoveryCodes } = useSession();
  const { locale, currency } = usePreferences();
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<Registration['role']>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [city, setCity] = useState('');
  const [subjectIds, setSubjects] = useState<number[]>([]);
  const [grade, setGrade] = useState('');
  const [goal, setGoal] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [validation, setValidation] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [resendAt, setResendAt] = useState(0);
  useEffect(() => {
    if (!resendAt) return;
    const timer = window.setTimeout(() => setResendAt(0), Math.max(0, resendAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [resendAt]);
  const subjects = useQuery({
    queryKey: ['public', 'subjects'],
    queryFn: ({ signal }) => resources.subjects(signal),
    enabled: role === 'tutor',
  });
  const options = useQuery({
    queryKey: ['public', 'tutor-options'],
    queryFn: ({ signal }) => resources.tutorOptions(signal),
    enabled: role === 'tutor',
  });

  if (status === 'authenticated' && !recoveryCodes) return <Navigate to={destination} replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (pending) return;

    setError(null);
    setValidation('');

    if (new TextEncoder().encode(password).length > 72) {
      setValidation('auth.passwordTooLong');

      return;
    }

    if (!name.trim() || password.length < 8) {
      setValidation('auth.invalidRegistration');

      return;
    }

    if (password !== confirm) {
      setValidation('auth.passwordMismatch');

      return;
    }

    if (role === 'tutor' && (!city.trim() || !subjectIds.length)) {
      setValidation('auth.tutorFields');

      return;
    }

    setPending(true);

    try {
      const result = await register({
        role,
        name: name.trim(),
        email: email.trim(),
        password,
        locale,
        currency,
        ...(role === 'tutor'
          ? { city: city.trim(), subjectIds }
          : role === 'student'
            ? { grade: grade ? Number(grade) : undefined, goal: goal.trim() }
            : {}),
      });

      if ('emailVerificationRequired' in result) {
        setSentTo(email.trim());
        setResendAt(Date.now() + 60000);
      } else if (!('mfaRequired' in result)) navigate(destination, { replace: true });
    } catch (error) {
      setError(error);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="page mx-auto max-w-3xl">
      <Card className="space-y-6">
        {recoveryCodes ? (
          <SavedRecovery destination={destination} />
        ) : mfaChallenge ? (
          <MfaFlow destination={destination} />
        ) : sentTo ? (
          <>
            <PageHeader
              title={t('auth.checkEmail')}
              description={t('auth.verificationSent', { email: sentTo })}
            />
            <Form onSubmit={submit} className="space-y-4" aria-busy={pending}>
              <p className="text-sm text-muted-foreground" role="status">
                {t('auth.verificationMailHelp')}
              </p>
              {!!error && (
                <p role="alert" className="text-destructive">
                  {authError(error, 'register')}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={pending || !!resendAt}>
                  {t('auth.resendVerification')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    setSentTo('');
                    setError(null);
                  }}
                >
                  {t('auth.changeVerificationEmail')}
                </Button>
              </div>
            </Form>
          </>
        ) : (
          <>
            <PageHeader
              title={t('auth.registerTitle')}
              description={t(step === 1 ? 'auth.chooseRole' : 'auth.aboutYou')}
            />
            <p className="text-sm font-semibold text-muted-foreground">
              {t('auth.step', { step })}
            </p>
            {step === 1 ? (
              <div className="space-y-5">
                <fieldset className="space-y-3">
                  <legend className="sr-only">{t('Роль')}</legend>
                  {(
                    [
                      { role: 'student', icon: GraduationCap },
                      { role: 'tutor', icon: Presentation },
                      { role: 'parent', icon: Users },
                    ] as const
                  ).map(({ role: value, icon: Icon }) => (
                    <label
                      key={value}
                      className="flex cursor-pointer items-center gap-4 rounded-xl border bg-background p-5 transition-colors has-checked:border-ring has-checked:bg-secondary"
                    >
                      <Icon aria-hidden className="size-7 shrink-0" />
                      <span className="flex-1">
                        <span className="block font-semibold">
                          {t(
                            {
                              student: 'Ученик',
                              tutor: 'Репетитор',
                              parent: 'Родитель',
                            }[value]
                          )}
                        </span>
                        <span className="text-sm text-muted-foreground">
                          {t(`auth.role.${value}`)}
                        </span>
                      </span>
                      <input
                        type="radio"
                        name="registration-role"
                        value={value}
                        checked={role === value}
                        onChange={() => setRole(value)}
                        className="size-5 shrink-0 appearance-none rounded-full border border-border bg-background checked:border-[6px] checked:border-primary"
                      />
                    </label>
                  ))}
                </fieldset>
                <Button className="w-full" onClick={() => setStep(2)}>
                  {t('Далее')}
                </Button>
              </div>
            ) : (
              <Form onSubmit={submit} className="space-y-5" aria-busy={pending}>
                <div className="field">
                  <label htmlFor="register-name" className="label">
                    {t('auth.fullName')}
                  </label>
                  <Input
                    id="register-name"
                    autoComplete="name"
                    maxLength={255}
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={pending}
                  />
                </div>
                <div className="field">
                  <label htmlFor="register-email" className="label">
                    Email
                  </label>
                  <Input
                    id="register-email"
                    type="email"
                    autoComplete="username"
                    maxLength={254}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={pending}
                  />
                </div>
                <div className="field">
                  <label htmlFor="register-password" className="label">
                    {t('Пароль')}
                  </label>
                  <Input
                    id="register-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={pending}
                  />
                  <p className="text-sm text-muted-foreground">{t('auth.passwordHint')}</p>
                </div>
                <div className="field">
                  <label htmlFor="register-confirm" className="label">
                    {t('auth.confirmPassword')}
                  </label>
                  <Input
                    id="register-confirm"
                    type="password"
                    autoComplete="new-password"
                    required
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    disabled={pending}
                  />
                </div>
                {role === 'tutor' && (
                  <>
                    <div className="field">
                      <label htmlFor="register-city" className="label">
                        {t('landing.search.city')}
                      </label>
                      <CityInput
                        disabled={pending}
                        id="register-city"
                        value={city}
                        onValueChange={setCity}
                        cities={options.data?.cities || []}
                        placeholder={t('auth.yourCity')}
                      />
                    </div>
                    <fieldset className="space-y-3">
                      <legend className="font-semibold">{t('catalog.subjects')}</legend>
                      {subjects.isPending ? (
                        <LoadingState />
                      ) : subjects.isError ? (
                        <ErrorState retry={() => void subjects.refetch()} />
                      ) : (
                        subjects.data.map((subject) => (
                          <label
                            key={subject.id}
                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 hover:bg-background"
                          >
                            <Checkbox
                              checked={subjectIds.includes(subject.id)}
                              disabled={pending}
                              onChange={(e) =>
                                setSubjects((ids) =>
                                  e.target.checked
                                    ? [...ids, subject.id]
                                    : ids.filter((id) => id !== subject.id)
                                )
                              }
                            />
                            {subject.name}
                          </label>
                        ))
                      )}
                    </fieldset>
                    <p className="rounded-xl bg-secondary p-4 text-sm">{t('auth.tutorMfa')}</p>
                  </>
                )}
                {role === 'student' && (
                  <>
                    <div className="field">
                      <label htmlFor="register-grade" className="label">
                        {t('auth.grade')}
                      </label>
                      <Select
                        id="register-grade"
                        value={grade}
                        onValueChange={setGrade}
                        disabled={pending}
                        options={[
                          { value: '', label: t('auth.optional') },
                          ...Array.from({ length: 11 }, (_, index) => ({
                            value: String(index + 1),
                            label: String(index + 1),
                          })),
                        ]}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="register-goal" className="label">
                        {t('auth.goal')}
                      </label>
                      <Textarea
                        id="register-goal"
                        maxLength={2000}
                        rows={3}
                        className="w-full rounded-xl border bg-background p-4"
                        value={goal}
                        onChange={(e) => setGoal(e.target.value)}
                        disabled={pending}
                      />
                    </div>
                  </>
                )}
                {role === 'parent' && (
                  <p className="rounded-xl bg-secondary p-4 text-sm">{t('auth.parentLink')}</p>
                )}
                {validation && (
                  <p role="alert" className="text-destructive">
                    {t(validation)}
                  </p>
                )}
                {error !== null && (
                  <p role="alert" className="text-destructive">
                    {authError(error, 'register')}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <Button variant="secondary" disabled={pending} onClick={() => setStep(1)}>
                    {t('Назад')}
                  </Button>
                  <Button type="submit" disabled={pending} className="flex-1">
                    {t(pending ? 'auth.creating' : 'auth.registerSubmit')}
                  </Button>
                </div>
              </Form>
            )}
            {step === 1 && (
              <GoogleButton role={role} destination={destination} disabled={pending} />
            )}
            <Link to="/login" state={{ from: destination }} className="landing-text-link">
              {t('auth.haveAccount')}
            </Link>
            <p className="text-sm text-muted-foreground">
              <Link className="underline underline-offset-4" to="/terms">
                {t('help.terms')}
              </Link>{' '}
              ·{' '}
              <Link className="underline underline-offset-4" to="/privacy">
                {t('help.privacy')}
              </Link>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
