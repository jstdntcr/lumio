import { useRef, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import type { Booking } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { dateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { FormDialog } from '@/components/form-dialog';
import { localDateTime } from '@/features/tutors/booking-dialog';
import { ErrorState, LoadingState } from '@/components/states';
import { refreshCabinet } from './queries';

export function BookingResolution({
  booking,
  accept,
  onClose,
}: {
  booking: Booking;
  accept: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lock = useRef(false);
  const [mode, setMode] = useState('new');
  const [lessonId, setLessonId] = useState('');
  const [topic, setTopic] = useState(booking.subject?.name || '');
  const [when, setWhen] = useState(
    booking.requestedAt ? localDateTime(new Date(booking.requestedAt)) : ''
  );
  const [duration, setDuration] = useState('60');
  const [validation, setValidation] = useState('');
  const [from] = useState(() => new Date().toISOString());
  const existing = useInfiniteQuery({
    queryKey: ['private', 'lessons', 'booking-options', booking.tutorId, booking.subjectId, from],
    initialPageParam: 0,
    queryFn: ({ signal, pageParam }) =>
      resources.lessons(pageParam, signal, {
        tutorId: booking.tutorId,
        status: 'planned',
        from,
        limit: 100,
        ...(booking.subjectId ? { subjectId: booking.subjectId } : { withoutSubject: true }),
      }),
    getNextPageParam: (last) =>
      last.offset + last.items.length < last.total && last.items.length
        ? last.offset + last.items.length
        : undefined,
    enabled: accept && mode === 'existing',
  });
  const compatible =
    existing.data?.pages
      .flatMap((page) => page.items)
      .filter((lesson) => lesson.subject?.id === (booking.subjectId || undefined)) || [];
  const mutation = useMutation({
    mutationFn: () =>
      resources.bookingStatus(
        booking.id,
        !accept
          ? { status: 'rejected' }
          : mode === 'existing'
            ? { status: 'accepted', lessonId: Number(lessonId) }
            : {
                status: 'accepted',
                topic: topic.trim(),
                scheduledAt: new Date(when).toISOString(),
                durationMinutes: Number(duration),
              }
      ),
    onSuccess: () => {
      refreshCabinet();
      onClose();
    },
  });

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (lock.current) return;

    if (
      accept &&
      (mode === 'existing'
        ? !compatible.some((lesson) => lesson.id === Number(lessonId))
        : !topic.trim() ||
          !Number.isFinite(new Date(when).getTime()) ||
          new Date(when).getTime() <= Date.now() ||
          !Number.isInteger(+duration) ||
          +duration < 15 ||
          +duration > 1440)
    ) {
      setValidation('cab.lessonInvalid');

      return;
    }

    setValidation('');
    lock.current = true;

    try {
      await mutation.mutateAsync();
    } catch {
      /* Keep form values. */
    } finally {
      lock.current = false;
    }
  }

  const conflict = axios.isAxiosError(mutation.error) && mutation.error.response?.status === 409;

  return (
    <FormDialog
      pending={mutation.isPending}
      onClose={onClose}
      title={t(accept ? 'cab.acceptBooking' : 'cab.rejectBooking')}
      description={
        <>
          {booking.student?.name} · {booking.subject?.name}
        </>
      }
      descriptionClassName="text-muted-foreground"
    >
      <form onSubmit={submit} className="space-y-4" aria-busy={mutation.isPending}>
        {accept ? (
          <>
            <Select
              aria-label={t('cab.acceptMode')}
              value={mode}
              onValueChange={setMode}
              disabled={mutation.isPending}
              options={[
                { value: 'new', label: t('cab.newLesson') },
                { value: 'existing', label: t('cab.existingLesson') },
              ]}
            />
            {mode === 'existing' ? (
              existing.isPending ? (
                <LoadingState />
              ) : existing.isError ? (
                <ErrorState retry={() => void existing.refetch()} />
              ) : (
                <div className="field">
                  <label className="label" htmlFor="booking-existing">
                    {t('cab.chooseLesson')}
                  </label>
                  <Select
                    id="booking-existing"
                    value={lessonId}
                    onValueChange={setLessonId}
                    disabled={mutation.isPending}
                    options={[
                      { value: '', label: t('cab.chooseLesson') },
                      ...compatible.map((lesson) => ({
                        value: String(lesson.id),
                        label: `${lesson.topic} · ${dateTime(lesson.scheduledAt)}`,
                      })),
                    ]}
                  />
                  {existing.hasNextPage && (
                    <Button
                      variant="secondary"
                      disabled={existing.isFetchingNextPage}
                      onClick={() => void existing.fetchNextPage()}
                    >
                      {t('cab.moreLessons')}
                    </Button>
                  )}
                  {!compatible.length && (
                    <p className="text-sm text-muted-foreground">{t('cab.noCompatibleLesson')}</p>
                  )}
                </div>
              )
            ) : (
              <>
                <div className="field">
                  <label className="label" htmlFor="accept-topic">
                    {t('cab.topic')}
                  </label>
                  <Input
                    id="accept-topic"
                    required
                    maxLength={255}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    disabled={mutation.isPending}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="accept-time">
                    {t('booking.when')}
                  </label>
                  <Input
                    id="accept-time"
                    required
                    type="datetime-local"
                    value={when}
                    onChange={(e) => setWhen(e.target.value)}
                    disabled={mutation.isPending}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="accept-duration">
                    {t('cab.duration')}
                  </label>
                  <Input
                    id="accept-duration"
                    required
                    type="number"
                    min="15"
                    max="1440"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    disabled={mutation.isPending}
                  />
                </div>
                <p className="text-sm text-muted-foreground">{t('booking.localTime')}</p>
              </>
            )}
          </>
        ) : (
          <p>{t('cab.rejectHint')}</p>
        )}
        {validation && (
          <p role="alert" className="text-destructive">
            {t(validation)}
          </p>
        )}
        {mutation.isError && (
          <p role="alert" className="text-destructive">
            {conflict ? t('cab.bookingConflict') : errorMessage(mutation.error)}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {t(mutation.isPending ? 'cab.saving' : 'cab.confirm')}
        </Button>
      </form>
    </FormDialog>
  );
}
