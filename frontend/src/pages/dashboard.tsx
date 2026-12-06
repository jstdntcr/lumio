import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, FolderOpen, Users, Plus } from 'lucide-react';
import { useSession } from '@/features/auth/store';
import { displayName } from '@/lib/utils';
import { intlLocales } from '@/i18n';
import { resources } from '@/api/resources';
import type { Lesson } from '@/api/types';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/states';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Avatar } from '@/components/ui/avatar';
import { LessonCard } from '@/features/cabinet/lesson-card';
import { WeekControls, WeekSchedule } from '@/features/cabinet/week-schedule';
import { weekStart, dashboardRange } from '@/features/cabinet/dates';
import { LessonEditor } from '@/features/cabinet/lesson-editor';
import { BookingList } from '@/features/cabinet/booking-list';

function Countdown({ lesson }: { lesson: Lesson }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(timer);
  }, []);

  const remaining = Math.max(0, Math.ceil((new Date(lesson.scheduledAt).getTime() - now) / 1000));
  const days = Math.floor(remaining / 86400);
  const hours = Math.floor((remaining % 86400) / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);

  return (
    <p className="font-semibold text-accent-foreground">
      {remaining ? t('cab.startsIn', { days, hours, minutes }) : t('cab.inProgress')}
    </p>
  );
}

export default function DashboardPage() {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(
    intlLocales[i18n.resolvedLanguage as keyof typeof intlLocales],
    { maximumFractionDigits: 1 }
  );
  const user = useSession((state) => state.user)!;
  const [start, setStart] = useState(() => weekStart());
  const [params, setParams] = useSearchParams();
  const [editor, setEditor] = useState<Lesson | 'new' | null>(null);
  const child = params.get('studentId') || '';
  const range = {
    ...dashboardRange(start),
    ...(child ? { studentId: child } : {}),
  };
  const query = useQuery({
    queryKey: ['private', 'dashboard', range],
    queryFn: ({ signal }) => resources.dashboard(range, signal),
    enabled: user.role !== 'admin',
    refetchInterval: 60000,
  });
  const data = query.data;

  return (
    <>
      <PageHeader
        title={t('Здравствуйте, {{name}}', { name: displayName(user) })}
        description={t(
          user.role === 'parent'
            ? 'Занятия и материалы связанных с вами детей.'
            : 'Ваше пространство для занятий и учебных материалов.'
        )}
      />
      {user.role === 'admin' ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-4">
            <Users aria-hidden />
            <h2 className="section-title">{t('Управление платформой')}</h2>
            <Button asChild>
              <Link to="/admin">{t('Открыть')}</Link>
            </Button>
          </Card>
          <Card className="space-y-4">
            <FolderOpen aria-hidden />
            <h2 className="section-title">{t('Учебные материалы')}</h2>
            <Button variant="secondary" asChild>
              <Link to="/materials">{t('Открыть материалы')}</Link>
            </Button>
          </Card>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <WeekControls start={start} onChange={setStart} />
            <div className="flex flex-wrap gap-2">
              {data?.tutor && (
                <>
                  <Button onClick={() => setEditor('new')}>
                    <Plus />
                    {t('cab.createLesson')}
                  </Button>
                  <Button variant="secondary" asChild>
                    <Link to="/materials?create=1">
                      <FolderOpen />
                      {t('cab.addMaterial')}
                    </Link>
                  </Button>
                </>
              )}
              <Button variant="secondary" asChild>
                <Link to="/lessons">
                  <CalendarDays />
                  {t('Занятия')}
                </Link>
              </Button>
            </div>
          </div>
          {user.role === 'parent' && (
            <div className="field max-w-md">
              <label htmlFor="dashboard-child" className="label">
                {t('cab.child')}
              </label>
              <Select
                id="dashboard-child"
                value={child}
                onValueChange={(value) => setParams(value ? { studentId: value } : {})}
                options={[
                  { value: '', label: t('cab.allChildren') },
                  ...(data?.children || []).map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  })),
                ]}
              />
            </div>
          )}
          {query.isPending ? (
            <LoadingState />
          ) : query.isError ? (
            <ErrorState retry={() => void query.refetch()} />
          ) : (
            data && (
              <>
                <dl className="grid grid-cols-3 gap-2 sm:gap-3">
                  {(user.role === 'tutor'
                    ? [
                        [t('cab.studentCount'), data.stats.students],
                        [t('cab.monthLessons'), data.stats.lessonsMonth],
                        [t('cab.averageRating'), data.stats.rating ?? '—'],
                      ]
                    : [
                        [t('cab.monthCompleted'), data.stats.completedMonth],
                        [t('cab.weekLessons'), data.week.total],
                        [t('cab.pendingBookings'), data.stats.pendingBookings],
                      ]
                  ).map(([label, value]) => (
                    <Card key={label} className="min-w-0 space-y-2 p-3 sm:p-5">
                      <dt className="break-words text-xs text-muted-foreground sm:text-sm">
                        {label}
                      </dt>
                      <dd className="text-2xl font-semibold tabular-nums sm:text-3xl">
                        {typeof value === 'number' ? number.format(value) : value}
                      </dd>
                    </Card>
                  ))}
                </dl>
                {user.role === 'parent' && !data.children.length ? (
                  <EmptyState title={t('cab.noChildren')} description={t('cab.noChildrenHint')} />
                ) : (
                  <>
                    {user.role !== 'tutor' && (
                      <section className="space-y-4" aria-label={t('cab.nextLesson')}>
                        <h2 className="section-title">{t('cab.nextLesson')}</h2>
                        {data.upcoming[0] ? (
                          <Card className="space-y-4 border-l-4 border-primary bg-secondary">
                            <Countdown lesson={data.upcoming[0]} />
                            <LessonCard lesson={data.upcoming[0]} featured />
                            <Button asChild>
                              <Link to={`/lessons/${data.upcoming[0].id}`}>
                                {t('cab.goToLesson')}
                              </Link>
                            </Button>
                          </Card>
                        ) : (
                          <EmptyState
                            title={t('Занятий пока нет')}
                            description={t('После подтверждения заявки занятия появятся здесь.')}
                          />
                        )}
                      </section>
                    )}
                    {user.role !== 'tutor' && data.upcoming.length > 1 && (
                      <section className="space-y-4">
                        <h2 className="section-title">{t('cab.upcoming')}</h2>
                        <div className="grid gap-3 md:grid-cols-3">
                          {data.upcoming.slice(1).map((lesson) => (
                            <LessonCard key={lesson.id} lesson={lesson} />
                          ))}
                        </div>
                      </section>
                    )}
                    {user.role === 'tutor' && (
                      <section className="space-y-4" aria-label={t('cab.newBookings')}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h2 className="section-title">
                            {t('cab.newBookings')} · {data.stats.pendingBookings}
                          </h2>
                          <Link to="/bookings" className="landing-text-link">
                            {t('cab.allBookings')}
                          </Link>
                        </div>
                        {data.bookings.some((booking) => booking.status === 'pending') ? (
                          <BookingList
                            canResolve
                            bookings={data.bookings.filter(
                              (booking) => booking.status === 'pending'
                            )}
                          />
                        ) : (
                          <p className="text-muted-foreground">{t('cab.noBookings')}</p>
                        )}
                      </section>
                    )}
                    <section className="space-y-4">
                      <h2 className="section-title">{t('cab.weekSchedule')}</h2>
                      <WeekSchedule
                        start={start}
                        lessons={data.week.items}
                        total={data.week.total}
                        onEdit={data.tutor ? (lesson) => setEditor(lesson) : undefined}
                      />
                    </section>
                    {user.role !== 'tutor' && (
                      <section className="space-y-4">
                        <h2 className="section-title">{t('cab.myTutors')}</h2>
                        {data.tutors.length ? (
                          <div className="flex flex-wrap gap-3">
                            {data.tutors.map((tutor) => (
                              <Link
                                to={`/tutors/${tutor.id}`}
                                key={tutor.id}
                                className="flex min-h-14 items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-secondary"
                              >
                                <Avatar name={tutor.name} />
                                <span className="font-semibold">{tutor.name}</span>
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <Link to="/tutors" className="landing-text-link">
                            {t('Найти репетитора')}
                          </Link>
                        )}
                      </section>
                    )}
                    {user.role !== 'tutor' && (
                      <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <h2 className="section-title">{t('cab.bookingUpdates')}</h2>
                          <Link to="/bookings" className="landing-text-link">
                            {t('cab.allBookings')}
                          </Link>
                        </div>
                        {data.bookings.length ? (
                          <BookingList bookings={data.bookings.slice(0, 5)} />
                        ) : (
                          <p className="text-muted-foreground">{t('cab.noBookings')}</p>
                        )}
                      </section>
                    )}
                    {user.role === 'parent' && (
                      <section className="space-y-3">
                        <h2 className="section-title">{t('cab.childrenProgress')}</h2>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {data.children.map((item) => (
                            <Card key={item.id}>
                              <h3 className="font-sans text-base font-semibold">{item.name}</h3>
                              <p>
                                {t('cab.completedForChild', {
                                  count: item.completedMonth,
                                })}
                              </p>
                            </Card>
                          ))}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {t('cab.paymentsUnavailable')}
                        </p>
                      </section>
                    )}
                  </>
                )}
              </>
            )
          )}
          {editor && data?.tutor && (
            <LessonEditor
              tutor={data.tutor}
              students={data.students}
              lesson={editor === 'new' ? undefined : editor}
              onClose={() => setEditor(null)}
            />
          )}
        </>
      )}
    </>
  );
}
