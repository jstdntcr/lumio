import { afterEach, expect, it, vi } from 'vitest';
import { api } from './client';
import { resources } from './resources';
import { useSession } from '@/features/auth/store';

afterEach(() => {
  vi.restoreAllMocks();
  useSession.setState({ epoch: 0, status: 'anonymous', user: null });
});

it('rejects a successful write from the previous account after the session changes', async () => {
  let finish!: (value: { data: unknown }) => void;

  vi.spyOn(api, 'post').mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  useSession.setState({ epoch: 4 });

  const writing = resources.createBooking({
    tutorId: 1,
    studentId: 7,
    subjectId: 1,
    requestedAt: '2099-01-01T12:00:00Z',
    message: 'Learning',
  });

  useSession.setState({ epoch: 5 });
  finish({ data: { id: 1, status: 'pending' } });
  await expect(writing).rejects.toMatchObject({ code: 'ERR_CANCELED' });
});
