import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { Select } from '@/components/ui/select';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import { useTranslation } from 'react-i18next';
import type { Tutor } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { queryClient } from '@/lib/query-client';
import { dateTime } from '@/lib/utils';
import { TutorPrice } from '@/components/tutor-price';
import { Button } from '@/components/ui/button';
import { DateTimeInput } from '@/components/ui/date-time-input';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';

export function localDateTime(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0');

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function BookingDialog({
  tutor,
  studentId,
  open,
  onClose,
}: {
  tutor: Tutor;
  studentId: number;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lock = useRef(false);
  const [subject, setSubject] = useState(String(tutor.subjects[0]?.id || ''));
  const [when, setWhen] = useState('');
  const [message, setMessage] = useState('');
  const [validation, setValidation] = useState('');
  const mutation = useMutation({
    mutationFn: resources.createBooking,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['private', 'bookings'] });
    },
  });

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (lock.current) return;

    if (!tutor.subjects.some((item) => item.id === Number(subject)) || !message.trim()) {
      setValidation('booking.required');

      return;
    }

    const time = new Date(when);

    if (
      !Number.isFinite(time.getTime()) ||
      time.getTime() <= Date.now() ||
      time.getTime() > Date.now() + 366 * 86400000
    ) {
      setValidation('booking.future');

      return;
    }

    setValidation('');
    lock.current = true;

    try {
      await mutation.mutateAsync({
        tutorId: tutor.id,
        studentId,
        subjectId: Number(subject),
        requestedAt: time.toISOString(),
        message: message.trim(),
      });
    } catch {
      /* Render a retryable error without discarding the draft. */
    } finally {
      lock.current = false;
    }
  }

  const error = mutation.error;

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !mutation.isPending) onClose();
      }}
    >
      <DialogContent
        closeDisabled={mutation.isPending}
        onEscapeKeyDown={(event) => {
          if (mutation.isPending) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (mutation.isPending) event.preventDefault();
        }}
      >
        <DialogTitle className="section-title pr-8">
          {t(mutation.isSuccess ? 'booking.sent' : 'booking.title')}
        </DialogTitle>
        <DialogDescription className="text-muted-foreground">
          {t(mutation.isSuccess ? 'booking.confirmation' : 'booking.description', {
            name: tutor.name,
          })}
        </DialogDescription>
        {mutation.isSuccess ? (
          <div className="space-y-5">
            <p role="status" className="rounded-xl bg-secondary p-5">
              {t('booking.pending')}
            </p>
            <p>{dateTime(mutation.data.requestedAt)}</p>
            <Button className="w-full" onClick={onClose}>
              {t('Закрыть')}
            </Button>
          </div>
        ) : (
          <Form onSubmit={submit} className="space-y-5" aria-busy={mutation.isPending}>
            <div className="field">
              <label htmlFor="booking-subject" className="label">
                {t('booking.subject')}
              </label>
              <Select
                id="booking-subject"
                required
                disabled={mutation.isPending}
                value={subject}
                onValueChange={setSubject}
                options={tutor.subjects.map((item) => ({
                  value: String(item.id),
                  label: item.name,
                }))}
                className="w-full"
              />
            </div>
            <div className="field">
              <p className="label">{t('booking.when')}</p>
              <DateTimeInput
                id="booking-time"
                required
                min={localDateTime(new Date(Date.now() + 60000))}
                max={localDateTime(new Date(Date.now() + 366 * 86400000))}
                value={when}
                onChange={setWhen}
                disabled={mutation.isPending}
              />
              <p className="text-sm text-muted-foreground">{t('booking.dateLimit')}</p>
            </div>
            <div className="field">
              <label htmlFor="booking-message" className="label">
                {t('booking.goal')}
              </label>
              <Textarea
                id="booking-message"
                required
                maxLength={2000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={mutation.isPending}
                className="w-full rounded-xl border bg-background p-4"
              />
            </div>
            <div className="space-y-2 rounded-xl bg-card p-4">
              <p className="text-sm text-muted-foreground">{t('booking.estimate')}</p>
              {tutor.hourlyRate === null ? (
                <p>{t('booking.noPrice')}</p>
              ) : (
                <TutorPrice amount={tutor.hourlyRate} />
              )}
              <p className="text-sm text-muted-foreground">{t('booking.agreement')}</p>
            </div>
            {validation && (
              <p role="alert" className="text-destructive">
                {t(validation)}
              </p>
            )}
            {error && !axios.isCancel(error) && (
              <p role="alert" className="text-destructive">
                {axios.isAxiosError(error) && error.response?.status === 400
                  ? t('booking.invalid')
                  : errorMessage(error)}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={mutation.isPending}>
              {t(mutation.isPending ? 'booking.sending' : 'booking.submit')}
            </Button>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
