import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { api } from './client';
import { authTransport } from './transport';
import type { Session } from './types';
import { useSession } from '@/features/auth/store';
import { refreshSession, logout, login } from '@/features/auth/session';
import { queryClient } from '@/lib/query-client';
const user = {
  id: 1,
  email: 'student@example.com',
  name: 'Student',
  avatarUrl: null,
  role: 'student' as const,
  locale: 'ru' as const,
  currency: 'BYN' as const,
};
const session: Session = { accessToken: 'fresh-token', expiresIn: 900, user };
const response = (config: InternalAxiosRequestConfig, data: unknown, status = 200) => ({
  config,
  data,
  status,
  statusText: String(status),
  headers: new AxiosHeaders(),
});

function unauthorized(config: InternalAxiosRequestConfig): never {
  throw new AxiosError(
    'Unauthorized',
    'ERR_BAD_REQUEST',
    config,
    undefined,
    response(config, { error: 'Unauthorized' }, 401)
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });

  return { promise, resolve };
}

beforeEach(() => {
  useSession.setState({
    status: 'authenticated',
    accessToken: 'old-token',
    user,
    epoch: 0,
    authAction: false,
  });
  queryClient.clear();
});

describe('API session lifecycle', () => {
  it('deduplicates concurrent 401 refreshes and retries with the new token', async () => {
    const gate = deferred<void>();
    const refresh = vi.fn(async (config: InternalAxiosRequestConfig) => {
      await gate.promise;

      return response(config, session);
    });

    authTransport.defaults.adapter = refresh;
    api.defaults.adapter = async (config) => {
      if (config.headers.get('Authorization') === 'Bearer old-token') unauthorized(config);

      return response(config, { ok: true });
    };

    const a = api.get('/lessons');
    const b = api.get('/materials');

    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    gate.resolve();
    expect((await Promise.all([a, b])).map((r) => r.data.ok)).toEqual([true, true]);
    expect(useSession.getState().accessToken).toBe('fresh-token');
  });
  it('clears private cache and identity when refresh is rejected', async () => {
    queryClient.setQueryData(['private', 'lessons'], [{ id: 1 }]);
    authTransport.defaults.adapter = async (config) => unauthorized(config);
    await expect(refreshSession()).rejects.toBeInstanceOf(AxiosError);
    expect(useSession.getState().status).toBe('anonymous');
    expect(useSession.getState().accessToken).toBeNull();
    expect(queryClient.getQueryData(['private', 'lessons'])).toBeUndefined();
  });
  it('waits for a pending refresh before logout and rejects its stale state', async () => {
    const gate = deferred<void>();
    const order: string[] = [];

    authTransport.defaults.adapter = async (config) => {
      if (config.url === '/auth/refresh') {
        order.push('refresh-start');
        await gate.promise;
        order.push('refresh-end');

        return response(config, session);
      }

      order.push('logout');

      return response(config, null, 204);
    };

    const refreshing = refreshSession().catch((error) => error);
    const loggingOut = logout();

    await vi.waitFor(() => expect(order).toEqual(['refresh-start']));
    gate.resolve();
    await refreshing;
    await loggingOut;
    expect(order).toEqual(['refresh-start', 'refresh-end', 'logout']);
    expect(useSession.getState().status).toBe('anonymous');
    expect(useSession.getState().user).toBeNull();
  });
  it('does not start a new refresh while logout is pending', async () => {
    const gate = deferred<void>();
    const called = vi.fn();

    authTransport.defaults.adapter = async (config) => {
      called(config.url);
      await gate.promise;

      return response(config, null, 204);
    };

    const pending = logout();

    await vi.waitFor(() => expect(called).toHaveBeenCalledWith('/auth/logout'));
    await expect(refreshSession()).rejects.toMatchObject({
      code: 'ERR_CANCELED',
    });
    expect(called).toHaveBeenCalledTimes(1);
    gate.resolve();
    await pending;
  });
  it('does not refresh a response from a previous identity', async () => {
    const gate = deferred<void>();
    const refresh = vi.fn();

    authTransport.defaults.adapter = refresh;
    api.defaults.adapter = async (config) => {
      await gate.promise;

      return unauthorized(config);
    };

    const request = api.get('/lessons');

    await Promise.resolve();
    await Promise.resolve();
    useSession.setState({ epoch: 1, accessToken: 'different-user' });
    gate.resolve();
    await expect(request).rejects.toMatchObject({ code: 'ERR_CANCELED' });
    expect(refresh).not.toHaveBeenCalled();
    expect(useSession.getState().accessToken).toBe('different-user');
  });
  it('leaves the loading state after a rejected login', async () => {
    useSession.setState({ status: 'loading', accessToken: null, user: null });
    authTransport.defaults.adapter = async (config) => unauthorized(config);
    await expect(login('student@example.com', 'wrong')).rejects.toBeInstanceOf(AxiosError);
    expect(useSession.getState().status).toBe('anonymous');
  });
  it('does not pretend server logout succeeded on a network error', async () => {
    authTransport.defaults.adapter = async (config) => {
      throw new AxiosError('Network error', 'ERR_NETWORK', config);
    };
    await expect(logout()).rejects.toBeInstanceOf(AxiosError);
    expect(useSession.getState().status).toBe('authenticated');
  });
});
