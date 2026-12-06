import { create } from 'zustand';
import type { User, MfaChallenge } from '@/api/types';

export type SessionStatus = 'loading' | 'authenticated' | 'anonymous' | 'unavailable';

interface SessionState {
  status: SessionStatus;
  accessToken: string | null;
  user: User | null;
  epoch: number;
  authAction: boolean;
  mfaChallenge: MfaChallenge | null;
  recoveryCodes: string[] | null;
}
// Access tokens intentionally stay in memory. Refresh cookies are HttpOnly.
export const useSession = create<SessionState>(() => ({
  status: 'loading',
  accessToken: null,
  user: null,
  epoch: 0,
  authAction: false,
  mfaChallenge: null,
  recoveryCodes: null,
}));
