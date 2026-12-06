import { PreferenceControls } from '@/components/preferences';
import { formatDate } from '@/i18n/dates';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  FolderOpen,
  Home,
  LogOut,
  Menu,
  UserRound,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import type { Role } from '@/api/types';
import { useSession } from '@/features/auth/store';
import { logout } from '@/features/auth/session';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn, displayName } from '@/lib/utils';
import { useRealtime } from '@/lib/realtime';
import { HelpLinks } from '@/components/help-links';
const roles: Record<Role, string> = {
  student: 'Кабинет ученика',
  tutor: 'Кабинет репетитора',
  parent: 'Кабинет родителя',
  admin: 'Администрирование',
};

export function CabinetLayout() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user)!;
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const connected = useRealtime();
  const nav =
    user.role === 'admin'
      ? [
          { to: '/admin', label: t('admin.stats'), icon: BarChart3 },
          { to: '/admin/users', label: t('admin.users'), icon: Users },
          { to: '/admin/entities', label: t('admin.entities'), icon: FolderOpen },
          { to: '/admin/subjects', label: t('admin.subjects'), icon: BookOpen },
          {
            to: '/admin/lessons',
            label: t('admin.lessons'),
            icon: CalendarDays,
          },
          { to: '/materials', label: t('Материалы'), icon: FolderOpen },
          { to: '/profile', label: t('Профиль'), icon: UserRound },
        ]
      : [
          { to: '/dashboard', label: t('Главная'), icon: Home },
          { to: '/lessons', label: t('Занятия'), icon: CalendarDays },
          { to: '/materials', label: t('Материалы'), icon: FolderOpen },
          { to: '/bookings', label: t('cab.allBookings'), icon: Users },
          { to: '/profile', label: t('Профиль'), icon: UserRound },
        ];
  const links = (
    <nav aria-label={t('Личный кабинет')} className="grid gap-2">
      {nav.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/admin'}
          onClick={() => setMenu(false)}
          className={({ isActive }) =>
            cn(
              'flex min-h-13 items-center gap-3 rounded-md px-5 font-semibold transition-colors hover:bg-muted',
              isActive && 'bg-accent text-accent-foreground'
            )
          }
        >
          <Icon className="size-5" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );

  async function leave() {
    setPending(true);

    try {
      await logout();
      setConfirm(false);
    } catch {
      toast.error(t('Не удалось завершить сессию на сервере. Повторите выход.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden flex-col gap-6 border-r border-border bg-card p-5 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
        <div className="px-3 pt-3">
          <Brand />
          <p className="mt-2 text-sm text-muted-foreground">{t(roles[user.role])}</p>
        </div>
        {links}
        <div className="mt-auto space-y-3 pt-10">
          <div className="flex min-w-0 items-center gap-3 rounded-xl bg-background p-3">
            <Avatar name={displayName(user)} url={user.avatarUrl} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{displayName(user)}</p>
              <p className="text-sm text-muted-foreground">
                {user.role === 'admin'
                  ? t('Администратор')
                  : user.role === 'parent'
                    ? t('Родитель')
                    : user.role === 'tutor'
                      ? t('Репетитор')
                      : t('Ученик')}
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            className="w-full justify-start"
            onClick={() => setConfirm(true)}
          >
            <LogOut />
            {t('Выйти')}
          </Button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-5 pt-5 md:px-8 lg:flex lg:flex-wrap lg:justify-between xl:px-10">
          <div className="lg:hidden">
            <Brand />
          </div>
          <p className="hidden text-sm text-muted-foreground lg:block">
            {formatDate(new Date(), 'date')}
          </p>
          <div className="contents lg:flex lg:flex-wrap lg:items-center lg:gap-2">
            <div className="order-2 col-span-2 lg:order-none">
              <PreferenceControls className="grid grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)] sm:flex" />
            </div>
            <span
              className="order-3 col-span-2 text-sm text-muted-foreground lg:order-none"
              role="status"
            >
              {connected ? t('На связи') : t('Нет соединения')}
            </span>
            <Button variant="ghost" asChild className="hidden lg:inline-flex">
              <Link to="/tutors">
                <BookOpen />
                {t('Репетиторы')}
              </Link>
            </Button>
            <Dialog open={menu} onOpenChange={setMenu}>
              <DialogTrigger asChild>
                <Button
                  className="justify-self-end lg:hidden"
                  variant="secondary"
                  size="icon"
                  aria-label={t('Открыть навигацию')}
                >
                  <Menu />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogTitle className="section-title">{t(roles[user.role])}</DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  {displayName(user)}
                </DialogDescription>
                {links}
                <Button
                  variant="secondary"
                  onClick={() => {
                    setMenu(false);
                    setConfirm(true);
                  }}
                >
                  <LogOut />
                  {t('Выйти')}
                </Button>
              </DialogContent>
            </Dialog>
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="page">
          <Outlet />
        </main>
        <footer className="px-4 pb-6 md:px-8 xl:px-10">
          <HelpLinks />
        </footer>
      </div>
      <Dialog
        open={confirm}
        onOpenChange={(value) => {
          if (!pending) setConfirm(value);
        }}
      >
        <DialogContent
          onEscapeKeyDown={(event) => {
            if (pending) event.preventDefault();
          }}
          onPointerDownOutside={(event) => {
            if (pending) event.preventDefault();
          }}
        >
          <DialogTitle className="section-title pr-8">{t('Выйти из Lumio?')}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {t('Для доступа к занятиям и материалам потребуется снова войти.')}
          </DialogDescription>
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="secondary" disabled={pending} onClick={() => setConfirm(false)}>
              {t('Остаться')}
            </Button>
            <Button disabled={pending} onClick={() => void leave()}>
              {pending ? t('Выходим…') : t('Выйти')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
