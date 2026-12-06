import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { PreferenceControls } from '@/components/preferences';
import { Brand } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/auth/store';
import { AmbientBackground } from '@/components/ambient-background';
import { HelpLinks } from '@/components/help-links';

export function PublicLayout() {
  const { t } = useTranslation();
  const authenticated = useSession((s) => s.status === 'authenticated');
  const { pathname } = useLocation();
  const account = authenticated ? '/dashboard' : '/login';

  return (
    <div className={`relative isolate min-h-dvh ${pathname === '/' ? 'landing-surface' : ''}`}>
      <AmbientBackground />
      <header className="site-width grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-5 gap-y-3 py-4 lg:flex lg:flex-wrap lg:justify-between">
        <Brand />
        <nav
          aria-label={t('Основная навигация')}
          className="order-3 col-span-2 flex w-full flex-wrap items-center justify-center gap-x-5 border-t pt-2 text-sm font-semibold lg:order-none lg:w-auto lg:border-0 lg:pt-0"
        >
          <Link to="/tutors" className="inline-flex min-h-11 items-center hover:underline">
            {t('Репетиторы')}
          </Link>
          {!authenticated && (
            <Link to="/#how-it-works" className="inline-flex min-h-11 items-center hover:underline">
              {t('landing.how.title')}
            </Link>
          )}
          {!authenticated && (
            <Link to="/#pricing" className="inline-flex min-h-11 items-center hover:underline">
              {t('landing.nav.pricing')}
            </Link>
          )}
        </nav>
        <div className="contents lg:flex lg:flex-wrap lg:items-center lg:justify-end lg:gap-2">
          <div className="order-2 col-span-2 lg:order-none">
            <PreferenceControls className="grid grid-cols-[minmax(0,1.2fr)_auto_minmax(0,1fr)] sm:flex" />
          </div>
          <Button variant="secondary" size="sm" className="justify-self-end" asChild>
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
          <HelpLinks />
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
              {!authenticated && (
                <Link className="landing-text-link text-sm" to="/#how-it-works">
                  {t('landing.how.title')}
                </Link>
              )}
              {!authenticated && (
                <Link className="landing-text-link text-sm" to="/#pricing">
                  {t('landing.nav.pricing')}
                </Link>
              )}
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
