import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { MapPin, GraduationCap, Star } from 'lucide-react';
import axios from 'axios';
import { resources } from '@/api/resources';
import { useSession } from '@/features/auth/store';
import { TutorReviews } from '@/features/tutors/reviews';
import { BookingDialog } from '@/features/tutors/booking-dialog';
import { TutorPhoto } from '@/features/tutors/photo';
import { TutorPrice } from '@/components/tutor-price';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePreferences } from '@/i18n/preferences';
import { intlLocales } from '@/i18n';

export default function TutorPage() {
  const { t } = useTranslation();
  const id = Number(useParams().id);
  const valid = Number.isSafeInteger(id) && id > 0;
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const { status, user, authAction } = useSession();
  const authenticated = status === 'authenticated';
  const locale = usePreferences((s) => s.locale);
  const query = useQuery({
    queryKey: ['public', 'tutor', id],
    queryFn: ({ signal }) => resources.tutor(id, signal),
    enabled: valid,
  });
  const interaction = useQuery({
    queryKey: ['private', 'tutor-interaction', id, user?.id],
    queryFn: ({ signal }) => resources.interaction(id, signal),
    enabled: valid && authenticated && !!query.data,
  });
  const canBook =
    authenticated &&
    user?.role === 'student' &&
    !!interaction.data?.studentId &&
    !!query.data?.subjects.length &&
    !authAction;
  const requested = params.get('book') === '1';

  useEffect(() => {
    if (requested && canBook) setOpen(true);
  }, [requested, canBook]);

  function close() {
    setOpen(false);

    if (requested)
      setParams(
        (current) => {
          const next = new URLSearchParams(current);

          next.delete('book');

          return next;
        },
        { replace: true }
      );
  }

  if (!valid)
    return (
      <div className="page">
        <EmptyState
          title={t('Неверный адрес')}
          description={t('Выберите преподавателя из каталога.')}
        />
      </div>
    );

  const tutor = query.data;

  return (
    <div className="page">
      <Link to="/tutors" className="landing-text-link">
        {t('Все репетиторы')}
      </Link>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        axios.isAxiosError(query.error) && query.error.response?.status === 404 ? (
          <EmptyState
            title={t('Запись не найдена.')}
            description={t('Выберите преподавателя из каталога.')}
          />
        ) : (
          <ErrorState retry={() => void query.refetch()} />
        )
      ) : (
        tutor && (
          <>
            <section
              aria-label={t('profile.summary')}
              className="grid gap-7 rounded-xl bg-card p-6 md:grid-cols-[minmax(0,1fr)_auto] md:p-9"
            >
              <div className="space-y-5">
                <div className="flex flex-wrap items-center gap-5">
                  <TutorPhoto name={tutor.name} url={tutor.photoUrl} />
                  <PageHeader title={tutor.name} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {tutor.subjects.map((subject) => (
                    <Badge key={subject.id}>{subject.name}</Badge>
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-3 text-sm text-muted-foreground">
                  <p className="flex items-center gap-2">
                    <MapPin aria-hidden className="size-4" />
                    {tutor.city || t('profile.cityMissing')}
                  </p>
                  {tutor.experienceYears !== null && (
                    <p className="flex items-center gap-2">
                      <GraduationCap aria-hidden className="size-4" />
                      {t('profile.experience', {
                        count: tutor.experienceYears,
                      })}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <Star aria-hidden className="size-4" />
                    {tutor.reviewCount
                      ? `${new Intl.NumberFormat(intlLocales[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(tutor.rating)} · ${t('reviews', { count: tutor.reviewCount })}`
                      : t('Пока без отзывов')}
                  </p>
                </div>
              </div>
              <div className="flex max-w-sm flex-col justify-center gap-4">
                <TutorPrice amount={tutor.hourlyRate} />
                {!authenticated ? (
                  <Button asChild disabled={status === 'loading' || authAction}>
                    <Link to="/login" state={{ from: `/tutors/${id}?book=1` }}>
                      {t('profile.book')}
                    </Link>
                  </Button>
                ) : (
                  <Button disabled={!canBook} onClick={() => setOpen(true)}>
                    {t('profile.book')}
                  </Button>
                )}
                {authenticated && user?.role !== 'student' ? (
                  <p className="text-sm text-muted-foreground">{t('booking.studentOnly')}</p>
                ) : !tutor.subjects.length ? (
                  <p className="text-sm text-muted-foreground">{t('booking.unavailable')}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('booking.shortHint')}</p>
                )}
              </div>
            </section>
            {authenticated && interaction.isError && (
              <ErrorState retry={() => void interaction.refetch()} />
            )}
            <Tabs
              value={params.get('tab') === 'reviews' ? 'reviews' : 'about'}
              onValueChange={(value) =>
                setParams(
                  (current) => {
                    const next = new URLSearchParams(current);

                    if (value === 'about') next.delete('tab');
                    else next.set('tab', value);

                    return next;
                  },
                  { replace: true }
                )
              }
            >
              <TabsList aria-label={t('profile.sections')}>
                <TabsTrigger value="about">{t('О преподавателе')}</TabsTrigger>
                <TabsTrigger value="reviews">{t('reviews.title')}</TabsTrigger>
              </TabsList>
              <TabsContent value="about" className="mt-6">
                <Card className="space-y-4">
                  <h2 className="section-title">{t('О преподавателе')}</h2>
                  <p className="break-words whitespace-pre-wrap">
                    {tutor.bio || t('Преподаватель пока не добавил описание.')}
                  </p>
                </Card>
              </TabsContent>
              <TabsContent value="reviews" className="mt-6">
                <TutorReviews
                  key={`${id}:${user?.id || 'guest'}`}
                  tutorId={id}
                  interaction={interaction.data}
                />
              </TabsContent>
            </Tabs>
            {canBook && open && (
              <BookingDialog
                key={`${id}:${user?.id}`}
                tutor={tutor}
                studentId={interaction.data!.studentId!}
                open={open}
                onClose={close}
              />
            )}
          </>
        )
      )}
    </div>
  );
}
