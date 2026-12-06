import { CanceledError } from 'axios';
import { useSession } from '@/features/auth/store';

export async function write<T>(operation: () => Promise<{ data: T }>) {
  const epoch = useSession.getState().epoch;
  const { data } = await operation();

  if (useSession.getState().epoch !== epoch) throw new CanceledError('Session changed');

  return data;
}
