import axios from 'axios';
import { errorMessage } from '@/api/client';
import i18n from '@/i18n';

export function authError(
  error: unknown,
  context: 'login' | 'register' | 'mfa' | 'google' = 'login'
) {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    const code = error.response?.data?.code;

    if (
      typeof code === 'string' &&
      ['google_conflict', 'google_cancelled', 'google_unavailable', 'google_failed'].includes(code)
    )
      return i18n.t(`auth.${code}`);

    if (context === 'register' && status === 409) return i18n.t('auth.emailExists');

    if (context === 'register' && status === 400) return i18n.t('auth.invalidRegistration');

    if (context === 'mfa' && status === 422) return i18n.t('auth.invalidCode');

    if (context === 'mfa' && (status === 400 || status === 401)) return i18n.t('auth.restartMfa');

    if (context === 'google' && status === 401) return i18n.t('auth.googleExpired');
  }

  return errorMessage(error);
}
