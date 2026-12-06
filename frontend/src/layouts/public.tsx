import { useTranslation } from 'react-i18next';
import { Link, Outlet } from 'react-router-dom';
import { PreferenceControls } from '@/components/preferences';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/store';
import { AmbientBackground } from '@/components/ambient-background';

export function PublicLayout() {
  const { t } = useTranslation();
  const authenticated = useSession((s) => s.status === 'authenticated');
  const account = authenticated ? '/dashboard' : '/login';

  return (
    <div className="relative isolate min-h-dvh">
      <AmbientBackground />
      <header className="site-width flex flex-wrap items-center justify-between gap-x-5 gap-y-3 py-4">
        <Brand />
        <nav
          aria-label={t('Основная навигация')}
          className="order-3 flex w-full flex-wrap items-center justify-center gap-x-5 border-t pt-2 text-sm font-semibold lg:order-none lg:w-auto lg:border-0 lg:pt-0"
        >
          <Link to="/tutors" className="inline-flex min-h-11 items-center hover:underline">
            {t('Репетиторы')}
          </Link>
          <Link to="/#how-it-works" className="inline-flex min-h-11 items-center hover:underline">
            {t('landing.how.title')}
          </Link>
          <Link to="/#pricing" className="inline-flex min-h-11 items-center hover:underline">
            {t('landing.nav.pricing')}
          </Link>
        </nav>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <PreferenceControls />
          <Button variant="secondary" size="sm" asChild>
            <Link to={account}>{authenticated ? t('Мой кабинет') : t('Войти')}</Link>
          </Button>
          {!authenticated && (
            <Button size="sm" className="hidden xl:inline-flex" asChild>
              <Link to="/register">{t('landing.nav.start')}</Link>
            </Button>
          )}
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <footer className="border-t border-border/80 bg-card/50">
        <div className="site-width space-y-6 py-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr]">
            <div>
              <Brand />
              <p className="mt-3 max-w-xs text-muted-foreground">{t('Учиться вместе проще')}</p>
            </div>
            <nav
              aria-label={t('landing.footer.platform')}
              className="grid content-start justify-items-start gap-1"
            >
              <h2 className="mb-2 font-sans text-base font-semibold">
                {t('landing.footer.platform')}
              </h2>
              <Link className="landing-text-link text-sm" to="/tutors">
                {t('Репетиторы')}
              </Link>
              <Link className="landing-text-link text-sm" to="/#how-it-works">
                {t('landing.how.title')}
              </Link>
              <Link className="landing-text-link text-sm" to="/#pricing">
                {t('landing.nav.pricing')}
              </Link>
            </nav>
            <nav
              aria-label={t('landing.footer.account')}
              className="grid content-start justify-items-start gap-1"
            >
              <h2 className="mb-2 font-sans text-base font-semibold">
                {t('landing.footer.account')}
              </h2>
              <Link className="landing-text-link text-sm" to={account}>
                {authenticated ? t('Мой кабинет') : t('Войти в кабинет')}
              </Link>
              <Link className="landing-text-link text-sm" to="/lessons">
                {t('Занятия')}
              </Link>
              <Link className="landing-text-link text-sm" to="/materials">
                {t('Материалы')}
              </Link>
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-5 border-t pt-6">
            <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} Lumio</p>
            <PreferenceControls />
          </div>
        </div>
      </footer>
    </div>
  );
}
