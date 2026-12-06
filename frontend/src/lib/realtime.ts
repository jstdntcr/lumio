import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { apiBase } from '@/api/transport';
import { refreshSession } from '@/features/auth/session';
import { useSession } from '@/features/auth/store';
import { queryClient } from './query-client';
import { create } from 'zustand';
import type { Socket } from 'socket.io-client';

export const useRealtimeSocket = create<{ socket: Socket | null }>(() => ({
  socket: null,
}));

export function useRealtime() {
  const token = useSession((state) => state.accessToken);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!token) return;

    const target = new URL(apiBase, window.location.origin).origin;
    const socket = io(target, { auth: { token } });

    useRealtimeSocket.setState({ socket });

    let active = true;
    let refreshing = false;
    const refresh = async () => {
      if (refreshing || !active) return;

      refreshing = true;

      try {
        await refreshSession();
      } catch {
        /* Session guard handles invalidation. */
      } finally {
        refreshing = false;
      }
    };

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', (reason) => {
      setConnected(false);

      if (reason === 'io server disconnect') void refresh();
    });
    socket.on('connect_error', (error) => {
      setConnected(false);

      if (error.data?.status === 401) void refresh();
    });

    const invalidate = () => {
      for (const key of ['dashboard', 'lessons', 'bookings'])
        void queryClient.invalidateQueries({ queryKey: ['private', key] });
    };

    socket.on('booking:updated', invalidate);
    socket.on('booking:requested', invalidate);

    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();

      if (useRealtimeSocket.getState().socket === socket)
        useRealtimeSocket.setState({ socket: null });

      setConnected(false);
    };
  }, [token]);

  return connected;
}
