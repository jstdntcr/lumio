import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { useSession } from '@/features/auth/store';
import { useRealtimeSocket } from '@/lib/realtime';
import { LessonRoomClient, type RoomState } from './client';
const empty: RoomState = {
  connection: 'connecting',
  canPublish: false,
  active: false,
  requesting: false,
  local: null,
  media: { microphone: false, camera: false, sharing: false },
  peers: [],
  messages: [],
  deleted: [],
  error: null,
  turnConfigured: false,
  revision: 0,
};
const subscribe = () => () => {};
const snapshot = () => empty;

export function useLessonRoom(lessonId: number) {
  const user = useSession((state) => state.user)!;
  const socket = useRealtimeSocket((state) => state.socket);
  const [client, setClient] = useState<LessonRoomClient | null>(null);
  // Layout cleanup also runs when Suspense hides the old route while the next chunk loads.
  useLayoutEffect(() => {
    const room = new LessonRoomClient(lessonId, user);

    setClient(room);

    return () => room.dispose();
  }, [lessonId, user.id, user.role]);
  useEffect(() => {
    if (client) client.attach(socket);

    return () => client?.attach(null);
  }, [client, socket]);

  const state = useSyncExternalStore(
    client?.subscribe || subscribe,
    client?.getSnapshot || snapshot,
    snapshot
  );

  return { client, state };
}
