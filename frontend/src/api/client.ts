import { t } from '@/i18n';
import axios, { CanceledError } from 'axios';
import { apiBase } from './transport';
import { useSession } from '@/features/auth/store';
import { refreshSession } from '@/features/auth/session';

declare module 'axios' {
  interface AxiosRequestConfig {
    _retried?: boolean;
    _sessionEpoch?: number;
  }
}

export const api = axios.create({
  baseURL: apiBase,
  withCredentials: true,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const state = useSession.getState();

  config._sessionEpoch = state.epoch;

  if (state.accessToken) config.headers.set('Authorization', `Bearer ${state.accessToken}`);
  else config.headers.delete('Authorization');

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (
      !axios.isAxiosError(error) ||
      error.response?.status !== 401 ||
      !error.config ||
      error.config._retried
    )
      throw error;

    const config = error.config;

    if (config._sessionEpoch !== useSession.getState().epoch)
      throw new CanceledError('Session changed');

    config._retried = true;

    const { accessToken } = await refreshSession();

    if (config._sessionEpoch !== useSession.getState().epoch)
      throw new CanceledError('Session changed');

    config.headers.set('Authorization', `Bearer ${accessToken}`);

    return api(config);
  }
);

export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response)
      return t('Нет связи с сервером. Проверьте подключение и попробуйте ещё раз.');

    if (error.response.status === 401) return t('Проверьте email и пароль или войдите заново.');

    if (error.response.status === 403) return t('У вас нет доступа к этому действию.');

    if (error.response.status === 404) return t('Запись не найдена.');

    if (error.response.status === 429) return t('Слишком много попыток. Попробуйте немного позже.');
  }

  return t('Не удалось выполнить действие. Попробуйте ещё раз.');
}
