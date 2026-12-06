import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Booking } from '@/api/types';
import { dateTime } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { BookingResolution } from './booking-resolution';

export const bookingLabels = {
  pending: 'cab.pending',
  accepted: 'cab.accepted',
  rejected: 'cab.rejected',
};

export function BookingList({
  bookings,
  canResolve = false,
}: {
  bookings: Booking[];
  canResolve?: boolean;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<{
    booking: Booking;
    accept: boolean;
  } | null>(null);

  return (
    <>
      <div className="grid gap-3">
        {bookings.map((booking) => (
          <Card
            key={booking.id}
            className="space-y-3 border border-border"
            data-booking-id={booking.id}
          >
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-sans text-base font-semibold">
                {canResolve ? booking.student?.name : booking.tutor?.name} ·{' '}
                {booking.subject?.name || t('Занятие')}
              </h3>
              <Badge
                className={
                  booking.status === 'accepted'
                    ? 'bg-secondary text-secondary-foreground'
                    : booking.status === 'rejected'
                      ? 'bg-muted text-muted-foreground'
                      : ''
                }
              >
                {t(bookingLabels[booking.status])}
              </Badge>
            </div>
            {booking.requestedAt && (
              <p className="text-sm text-muted-foreground">{dateTime(booking.requestedAt)}</p>
            )}
            {booking.message && (
              <p className="break-words whitespace-pre-wrap">{booking.message}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {canResolve && booking.status === 'pending' && (
                <>
                  <Button size="sm" onClick={() => setSelected({ booking, accept: true })}>
                    {t('cab.acceptBooking')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSelected({ booking, accept: false })}
                  >
                    {t('cab.rejectBooking')}
                  </Button>
                </>
              )}
              {booking.lessonId && (
                <Button variant="secondary" size="sm" asChild>
                  <Link to={`/lessons/${booking.lessonId}`}>{t('cab.goToLesson')}</Link>
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
      {selected && (
        <BookingResolution
          booking={selected.booking}
          accept={selected.accept}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
