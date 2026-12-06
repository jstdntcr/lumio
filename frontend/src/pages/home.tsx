import { Form } from '@/components/ui/form';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Atom,
  BookOpen,
  Calculator,
  CalendarDays,
  Check,
  Code2,
  FlaskConical,
  FolderOpen,
  Globe2,
  GraduationCap,
  Landmark,
  Languages,
  Leaf,
  MapPin,
  Search,
  Sprout,
  Users,
} from 'lucide-react';
import { resources } from '@/api/resources';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TutorCard } from '@/components/tutor-card';
import { LearningIllustration } from '@/components/learning-illustration';
import { AutoScrollRail } from '@/components/auto-scroll-rail';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { LandingReviews } from '@/features/landing/reviews';
import { useSession } from '@/features/auth/store';
import { currencies } from '@/i18n/preferences';
const subjectIcons: Record<string, typeof BookOpen> = {
  calculator: Calculator,
  atom: Atom,
  leaf: Leaf,
  landmark: Landmark,
  languages: Languages,
  flask: FlaskConical,
  'flask-conical': FlaskConical,
  code: Code2,
  'code-2': Code2,
  globe: Globe2,
  book: BookOpen,
  'book-open': BookOpen,
};

export default function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const authenticated = useSession((s) => s.status === 'authenticated');
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const tutors = useQuery({
    queryKey: ['public', 'landing', 'tutors'],
    queryFn: ({ signal }) => resources.featuredTutors(signal),
  });
  const subjects = useQuery({
    queryKey: ['public', 'subjects'],
    queryFn: ({ signal }) => resources.subjects(signal),
  });

  useEffect(() => {
    document.title = `${t('landing.hero.title')} — Lumio`;
  }, [t]);

  function find(event: FormEvent) {
    event.preventDefault();

    const params = new URLSearchParams();

    if (search.trim()) params.set('search', search.trim());

    if (city.trim()) params.set('city', city.trim());

    navigate(`/tutors${params.size ? `?${params}` : ''}`);
  }

  const account = authenticated ? '/dashboard' : '/login';

  return (
    <div className="page space-y-10 pb-10 md:space-y-14">
      <section
        aria-labelledby="hero-title"
        className="relative overflow-hidden rounded-xl bg-secondary p-6 text-secondary-foreground sm:p-7 lg:p-8"
      >
        <div className="grid items-center gap-5 lg:grid-cols-[1.3fr_1fr] lg:gap-8">
          <div className="relative space-y-6">
            <p className="landing-eyebrow flex items-center gap-2">
              <Sprout aria-hidden className="size-5" />
              {t('Учиться вместе проще')}
            </p>
            <h1
              id="hero-title"
              className="max-w-xl text-[2rem] leading-[1.15] tracking-tight sm:text-5xl lg:text-[3.5rem]"
            >
              {t('landing.hero.title')}
            </h1>
            <p className="max-w-lg text-base text-secondary-foreground/85 sm:text-lg">
              {t('landing.hero.description')}
            </p>
            <a
              href="#how-it-works"
              className="hidden min-h-11 items-center font-semibold underline decoration-current/40 underline-offset-4 sm:inline-flex"
            >
              {t('landing.how.title')}
            </a>
          </div>
          <div className="mx-auto hidden w-full lg:block">
            <LearningIllustration />
          </div>
        </div>
        <Form
          onSubmit={find}
          aria-label={t('landing.search.label')}
          className="relative mt-6 grid gap-3 rounded-xl border border-border/60 bg-popover p-4 text-foreground shadow-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,.7fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,.65fr)_auto]"
        >
          <div className="min-w-0">
            <label className="mb-1 block pl-4 text-sm font-semibold" htmlFor="home-search">
              {t('landing.search.query')}
            </label>
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-3.5 left-4 size-5 text-muted-foreground"
              />
              <Input
                id="home-search"
                type="search"
                maxLength={120}
                placeholder={t('landing.search.placeholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-w-0 bg-background pl-12"
              />
            </div>
          </div>
          <div className="min-w-0">
            <label className="mb-1 block pl-4 text-sm font-semibold" htmlFor="home-city">
              {t('landing.search.city')}
            </label>
            <div className="relative">
              <MapPin
                aria-hidden
                className="pointer-events-none absolute top-3.5 left-4 size-5 text-muted-foreground"
              />
              <Input
                id="home-city"
                autoComplete="address-level2"
                maxLength={80}
                placeholder={t('landing.search.anyCity')}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-w-0 bg-background pl-12"
              />
            </div>
          </div>
          <Button type="submit" className="min-h-12 self-end sm:col-span-2 lg:col-span-1">
            <Search aria-hidden />
            {t('landing.search.submit')}
          </Button>
        </Form>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          {tutors.data && (
            <span className="inline-flex items-center gap-2">
              <GraduationCap aria-hidden className="size-4" />
              {t('landing.available', { count: tutors.data.total })}
            </span>
          )}
          <span className="inline-flex items-center gap-2">
            <Users aria-hidden className="size-4" />
            {t('Индивидуально и в группе')}
          </span>
          <span className="inline-flex items-center gap-2">
            <Globe2 aria-hidden className="size-4" />
            {t('landing.hero.languages')}
          </span>
        </div>
      </section>

      <section aria-labelledby="subjects-title" className="space-y-5 border-t border-border pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="landing-eyebrow">{t('landing.subjects.eyebrow')}</p>
            <h2 id="subjects-title" className="landing-heading mt-3">
              {t('landing.subjects.title')}
            </h2>
          </div>
          <Link to="/tutors" className="landing-text-link">
            {t('Все репетиторы')}
          </Link>
        </div>
        {subjects.isPending ? (
          <LoadingState />
        ) : subjects.isError ? (
          <ErrorState retry={() => void subjects.refetch()} />
        ) : !subjects.data.length ? (
          <EmptyState
            title={t('Предметов пока нет')}
            description={t('Список предметов платформы пуст.')}
          />
        ) : (
          <AutoScrollRail label={t('landing.subjects.title')}>
            {(duplicate) =>
              subjects.data.map((subject) => {
                const Icon = subjectIcons[subject.iconName || ''] || BookOpen;

                return (
                  <li key={subject.id} className="subject-tile">
                    <Link
                      tabIndex={duplicate ? -1 : undefined}
                      onMouseDown={duplicate ? (event) => event.preventDefault() : undefined}
                      to={`/tutors?subjectId=${subject.id}`}
                      className="group flex h-full flex-col items-start gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-secondary"
                    >
                      <span className="grid size-10 place-items-center rounded-md bg-background transition-colors group-hover:bg-background/70">
                        <Icon aria-hidden className="size-6" />
                      </span>
                      <span className="subject-tile-name font-semibold">{subject.name}</span>
                    </Link>
                  </li>
                );
              })
            }
          </AutoScrollRail>
        )}
      </section>

      <section aria-labelledby="tutors-title" className="space-y-5 border-t border-border pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="landing-eyebrow">{t('landing.tutors.eyebrow')}</p>
            <h2 id="tutors-title" className="landing-heading mt-3">
              {t('landing.tutors.title')}
            </h2>
          </div>
          <Button variant="secondary" asChild>
            <Link to="/tutors">{t('Все репетиторы')}</Link>
          </Button>
        </div>
        {tutors.isPending ? (
          <LoadingState />
        ) : tutors.isError ? (
          <ErrorState retry={() => void tutors.refetch()} />
        ) : !tutors.data.items.length ? (
          <EmptyState
            title={t('Репетиторов пока нет')}
            description={t('Здесь появятся преподаватели, доступные на платформе.')}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tutors.data.items.slice(0, 4).map((tutor) => (
              <TutorCard key={tutor.id} tutor={tutor} heading="h3" />
            ))}
          </div>
        )}
      </section>

      <section
        id="how-it-works"
        tabIndex={-1}
        aria-labelledby="how-title"
        className="scroll-mt-8 space-y-8"
      >
        <div className="max-w-2xl">
          <p className="landing-eyebrow">{t('landing.how.eyebrow')}</p>
          <h2 id="how-title" className="landing-heading mt-3">
            {t('landing.how.title')}
          </h2>
          <p className="mt-4 text-muted-foreground">{t('landing.how.description')}</p>
        </div>
        <ol className="grid gap-6 md:grid-cols-3">
          {[
            { icon: Search, key: 'find' },
            { icon: BookOpen, key: 'meet' },
            { icon: CalendarDays, key: 'learn' },
          ].map(({ icon: Icon, key }, index) => (
            <li key={key} className="space-y-4 border-t border-border pt-6">
              <div className="flex items-center justify-between">
                <span className="grid size-12 place-items-center rounded-md bg-secondary">
                  <Icon aria-hidden className="size-6" />
                </span>
                <span className="text-sm font-semibold text-muted-foreground">
                  {t('landing.how.step', { step: index + 1 })}
                </span>
              </div>
              <h3 className="section-title">{t(`landing.how.${key}.title`)}</h3>
              <p className="text-muted-foreground">{t(`landing.how.${key}.description`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section
        id="pricing"
        tabIndex={-1}
        aria-labelledby="pricing-title"
        className="grid scroll-mt-8 gap-7 rounded-xl bg-card p-6 sm:p-8 md:grid-cols-[1.2fr_1fr] md:gap-12"
      >
        <div>
          <p className="landing-eyebrow">{t('landing.pricing.eyebrow')}</p>
          <h2 id="pricing-title" className="landing-heading mt-3">
            {t('landing.pricing.title')}
          </h2>
          <p className="mt-4 text-muted-foreground">{t('landing.pricing.description')}</p>
          <Link to="/tutors" className="landing-text-link mt-4">
            {t('landing.pricing.cta')}
          </Link>
        </div>
        <div className="flex flex-col justify-center gap-5">
          <div className="flex flex-wrap gap-2">
            {currencies.map((currency) => (
              <span key={currency} className="rounded-md bg-background px-3 py-1.5 font-semibold">
                {currency}
              </span>
            ))}
          </div>
          <ul className="space-y-3">
            {['landing.pricing.rate', 'landing.pricing.currency', 'landing.pricing.format'].map(
              (key) => (
                <li key={key} className="flex items-start gap-3">
                  <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent-foreground" />
                  {t(key)}
                </li>
              )
            )}
          </ul>
          <p className="text-sm text-muted-foreground">
            {t('Учебные курсы; суммы ориентировочные.')}
          </p>
        </div>
      </section>

      {!tutors.isPending && (
        <LandingReviews
          tutors={tutors.data?.items.slice(0, 4) || []}
          unavailable={tutors.isError}
        />
      )}

      <section
        aria-labelledby="start-title"
        className="relative overflow-hidden rounded-xl bg-primary p-7 text-primary-foreground sm:p-7 lg:p-8"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-20 size-72 rounded-full border-[40px] border-foreground/10"
        />
        <div className="relative grid items-center gap-7 md:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="landing-eyebrow">{t('landing.cta.eyebrow')}</p>
            <h2 id="start-title" className="landing-heading mt-3">
              {t('landing.cta.title')}
            </h2>
            <p className="mt-4 max-w-lg">{t('landing.cta.description')}</p>
          </div>
          <div className="space-y-5">
            <div className="flex flex-wrap gap-3">
              <Button asChild className="bg-foreground text-background">
                <Link to="/tutors">{t('Найти репетитора')}</Link>
              </Button>
              <Button
                variant="secondary"
                className="border-foreground/50 hover:bg-foreground/10"
                asChild
              >
                <Link to={account}>
                  {authenticated ? t('Перейти в кабинет') : t('Войти в кабинет')}
                </Link>
              </Button>
            </div>
            <p className="flex items-start gap-2 text-sm">
              <FolderOpen aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t('landing.cta.teachers')}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
