import { useTranslation } from 'react-i18next';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CalendarDays, FolderOpen, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/states';
import { useSession } from '@/features/auth/store';
import { login } from '@/features/auth/session';
import { demoAccounts, demoLoginEnabled, demoPassword } from '@/features/auth/demo';
import { safeReturnPath } from '@/features/auth/guard';
import { errorMessage } from '@/api/client';

export default function LoginPage() {const {t}=useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const status = useSession(s => s.status);
  const navigate = useNavigate(), location = useLocation();
  const destination = safeReturnPath((location.state as { from?: unknown } | null)?.from);

  if (status === 'authenticated') return <Navigate to={destination} replace />;

  async function signIn(loginEmail: string, loginPassword: string) {
    if (pending) return;
    setPending(true);
    setError(null);
    setEmail(loginEmail);
    setPassword(loginPassword);
    try {
      await login(loginEmail.trim(), loginPassword);
      navigate(destination, { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    void signIn(email, password);
  }

  return <div className="page grid items-start gap-7 md:grid-cols-2">
    <section className="hidden space-y-7 rounded-[2.5rem] bg-secondary p-10 text-secondary-foreground md:block">
      <h1 className="text-4xl leading-tight">{t("Всё для занятий — рядом")}</h1>
      <ul className="space-y-5">
        {[[CalendarDays, t("Расписание без переписок")], [FolderOpen, t("Материалы от преподавателя")], [Users, t("Индивидуально и в группе")]].map(([Icon, label]) => {
          const I = Icon as typeof CalendarDays;
          return <li key={String(label)} className="flex gap-3"><I aria-hidden className="size-6 shrink-0" />{String(label)}</li>;
        })}
      </ul>
    </section>
    <Card className="space-y-7">
      <PageHeader title={t("С возвращением")} description={t("Войдите, чтобы открыть занятия и материалы.")} />
      <form onSubmit={submit} className="space-y-5" aria-busy={pending}>
        <div className="field">
          <label className="label" htmlFor="email">Email</label>
          <Input id="email" type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} disabled={pending} aria-describedby={error ? 'login-error' : undefined} />
        </div>
        <div className="field">
          <label className="label" htmlFor="password">{t("Пароль")}</label>
          <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={pending} aria-describedby={error ? 'login-error' : undefined} />
        </div>
        {error !== null && <p id="login-error" role="alert" className="text-destructive">{errorMessage(error)}</p>}
        <Button type="submit" className="w-full" disabled={pending}>{pending ? t("Входим…") : t("Войти")}</Button>
      </form>
      {demoLoginEnabled && <section aria-label={t("Демо-доступ")} aria-busy={pending} className="space-y-3 rounded-3xl bg-background p-5">
        <h2 className="text-lg">{t("Демо-доступ")}</h2>
        <p className="text-sm text-muted-foreground">{t("Выберите роль для входа в тестовый аккаунт.")}</p>
        <div className="grid grid-cols-2 gap-2">
          {demoAccounts.map(account => <Button key={account.role} variant="secondary" size="sm" disabled={pending} onClick={() => void signIn(account.email, demoPassword)}>{t(account.label)}</Button>)}
        </div>
      </section>}
      <Link to="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-foreground underline underline-offset-4">{t("На главную")}</Link>
    </Card>
  </div>;
}
