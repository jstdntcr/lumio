import { queryClient } from '@/lib/query-client';

export function refreshCabinet() {
  for (const key of ['dashboard', 'lessons', 'bookings', 'materials', 'profile'])
    void queryClient.invalidateQueries({ queryKey: ['private', key] });
}
