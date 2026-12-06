import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ensureTabIdentity } from './tab-identity';
import { authTransport } from '@/api/transport';
import type { AuthConfig, Registration } from '@/api/types';
import { usePreferences } from '@/i18n/preferences';
import { Button } from '@/components/ui/button';

export function GoogleButton({
  role = 'student',
  destination,
  disabled = false,
}: {
  role?: Registration['role'];
  destination: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { locale, currency } = usePreferences();
  const config = useQuery({
    queryKey: ['public', 'auth-config'],
    queryFn: async ({ signal }) =>
      (await authTransport.get<AuthConfig>('/auth/config', { signal })).data,
  });

  async function start() {
    if (!config.data?.googleStartUrl) return;

    const url = new URL(config.data.googleStartUrl);

    url.search = new URLSearchParams({
      role,
      flow: 'browser',
      returnTo: destination,
      locale,
      currency,
      tabId: await ensureTabIdentity(),
    }).toString();
    window.location.assign(url.href);
  }

  return (
    <div className="space-y-2">
      <Button
        variant="secondary"
        className="w-full"
        disabled={disabled || !config.data?.googleAvailable}
        onClick={start}
      >
        <span
          aria-hidden
          className="grid size-6 place-items-center rounded-md bg-background font-bold"
        >
          G
        </span>
        {t('auth.google')}
      </Button>
      {!config.isPending && !config.data?.googleAvailable && (
        <p className="text-sm text-muted-foreground">{t('auth.googleUnavailable')}</p>
      )}
    </div>
  );
}
