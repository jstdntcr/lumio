import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { resources } from '@/api/resources';
import { useSession } from '@/features/auth/store';
import { PageHeader, LoadingState, ErrorState, EmptyState } from '@/components/states';
import { Select } from '@/components/ui/select';
import { BookingList, bookingLabels } from '@/features/cabinet/booking-list';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function BookingsPage() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const role = useSession((state) => state.user!.role);
  const query = useQuery({
    queryKey: ['private', 'bookings'],
    queryFn: ({ signal }) => resources.bookings(signal),
  });
  const items = query.data?.filter((booking) => !status || booking.status === status) || [];

  return (
    <>
      <PageHeader title={t('cab.allBookings')} description={t('cab.bookingUpdates')} />
      <Select
        aria-label={t('cab.bookingStatus')}
        value={status}
        onValueChange={setStatus}
        options={[
          { value: '', label: t('cab.allStatuses') },
          ...Object.entries(bookingLabels).map(([value, key]) => ({
            value,
            label: t(key),
          })),
        ]}
      />
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : items.length ? (
        <BookingList bookings={items} canResolve={role === 'tutor'} />
      ) : (
        <EmptyState
          title={t('cab.noBookings')}
          description={t('cab.noBookingsHint')}
          action={
            status ? (
              <Button variant="secondary" onClick={() => setStatus('')}>
                {t('polish.clearFilters')}
              </Button>
            ) : role === 'student' ? (
              <Button asChild>
                <Link to="/tutors">{t('Найти репетитора')}</Link>
              </Button>
            ) : undefined
          }
        />
      )}
    </>
  );
}
