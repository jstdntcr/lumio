import axios, { CanceledError } from 'axios';
import type { Session, AuthResult, Registration, PendingRegistration } from '@/api/types';
import { authTransport } from '@/api/transport';
import { queryClient } from '@/lib/query-client';
import { useSession } from './store';
let refreshPromise: Promise<Session> | undefined;

export function refreshSession(): Promise<Session> {
  if (useSession.getState().authAction)
    return Promise.reject(new CanceledError('Authentication action in progress'));

  if (refreshPromise) return refreshPromise;

  const epoch = useSession.getState().epoch;
  const request = authTransport
    .post<Session>('/auth/refresh', {})
    .then(({ data }) => {
      if (useSession.getState().epoch !== epoch) throw new CanceledError('Session changed');

      useSession.setState({
        status: 'authenticated',
        accessToken: data.accessToken,
        user: data.user,
      });

      return data;
    })
    .catch((error) => {
      if (useSession.getState().epoch === epoch) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          useSession.setState({
            status: 'anonymous',
            accessToken: null,
            user: null,
          });
          void queryClient.cancelQueries();
          queryClient.clear();
        } else if (!useSession.getState().accessToken) {
          useSession.setState({ status: 'unavailable' });
        }
      }

      throw error;
    });
  const tracked = request.finally(() => {
    if (refreshPromise === tracked) refreshPromise = undefined;
  });

  refreshPromise = tracked;

  return tracked;
}

export async function bootstrapSession() {
  try {
    await refreshSession();
  } catch {
    /* Public pages stay usable when the API is offline. */
  }
}

async function authAction<T extends AuthResult | PendingRegistration = AuthResult>(
  path: string,
  body: unknown,
  preserveChallenge = false
) {
  if (useSession.getState().authAction)
    throw new CanceledError('Authentication action in progress');

  const epoch = useSession.getState().epoch + 1;

  useSession.setState({
    epoch,
    authAction: true,
    ...(preserveChallenge ? {} : { mfaChallenge: null, recoveryCodes: null }),
  });
  await queryClient.cancelQueries();
  queryClient.clear();
  await refreshPromise?.catch(() => {});

  try {
    const { data } = await authTransport.post<T>(path, body);

    if (useSession.getState().epoch !== epoch) throw new CanceledError('Session changed');

    if ('emailVerificationRequired' in data) return data;

    if ('mfaRequired' in data)
      useSession.setState({
        status: 'anonymous',
        accessToken: null,
        user: null,
        mfaChallenge: data,
        recoveryCodes: null,
      });
    else
      useSession.setState({
        status: 'authenticated',
        accessToken: data.accessToken,
        user: data.user,
        mfaChallenge: null,
        recoveryCodes: data.recoveryCodes?.length ? data.recoveryCodes : null,
      });

    return data;
  } catch (error) {
    if (useSession.getState().epoch === epoch)
      useSession.setState({
        status: axios.isAxiosError(error) && !error.response ? 'unavailable' : 'anonymous',
        accessToken: null,
        user: null,
      });

    throw error;
  } finally {
    if (useSession.getState().epoch === epoch) useSession.setState({ authAction: false });
  }
}

export const login = (email: string, password: string) =>
  authAction('/auth/login', { email, password });

export const register = (body: Registration) =>
  authAction<AuthResult | PendingRegistration>('/auth/register', body);

export const confirmRegistration = (token: string, password: string) =>
  authAction('/auth/register/confirm', { token, password });

export const verifyMfa = (challengeToken: string, code: string, recovery = false) =>
  authAction(recovery ? '/auth/mfa/recover' : '/auth/mfa/verify', { challengeToken, code }, true);

let googlePromise: Promise<AuthResult> | undefined;

export function completeGoogle() {
  if (!googlePromise) {
    const operation = authAction('/auth/google/complete', {});

    googlePromise = operation;
    void operation
      .finally(() => {
        if (googlePromise === operation) googlePromise = undefined;
      })
      .catch(() => {});
  }

  return googlePromise;
}

export function cancelMfa() {
  useSession.setState({
    epoch: useSession.getState().epoch + 1,
    mfaChallenge: null,
    recoveryCodes: null,
    status: 'anonymous',
    user: null,
    accessToken: null,
  });
}

export function clearRecoveryCodes() {
  useSession.setState({ recoveryCodes: null });
}

export async function logout() {
  const epoch = useSession.getState().epoch + 1;

  useSession.setState({ epoch, authAction: true });
  await queryClient.cancelQueries();
  queryClient.clear();
  // Keep the current UI if the server cannot confirm logout, so the user can retry.
  try {
    await refreshPromise?.catch(() => {});
    await authTransport.post('/auth/logout', {});

    if (useSession.getState().epoch === epoch) {
      useSession.setState({
        status: 'anonymous',
        accessToken: null,
        user: null,
        mfaChallenge: null,
        recoveryCodes: null,
      });
      queryClient.clear();
    }
  } finally {
    if (useSession.getState().epoch === epoch) useSession.setState({ authAction: false });
  }
}
