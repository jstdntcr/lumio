import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Camera, Trash2 } from 'lucide-react';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { useSession } from '@/features/auth/store';
import { queryClient } from '@/lib/query-client';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import type { User } from '@/api/types';

export function AvatarEditor() {
  const { t } = useTranslation();
  const user = useSession((state) => state.user)!;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const update = (next: User) => {
    useSession.setState((state) => ({
      user: state.user?.id === next.id ? { ...state.user, avatarUrl: next.avatarUrl } : state.user,
    }));
    void queryClient.invalidateQueries({ queryKey: ['private', 'profile'] });
    void queryClient.invalidateQueries({ queryKey: ['public'] });
  };
  async function upload(file?: File) {
    if (!file || pending) return;
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError(t('avatar.invalid'));
      return;
    }
    setPending(true);
    setError('');
    try {
      const data = new FormData();
      data.append('avatar', file);
      update(await resources.uploadAvatar(data));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-3" aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={user.name || user.email} url={user.avatarUrl} />
        <label
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-control px-4 font-semibold focus-within:outline-2 focus-within:outline-ring ${pending ? 'pointer-events-none opacity-50' : ''}`}
        >
          <Camera aria-hidden className="size-5" />
          {t(pending ? 'avatar.uploading' : 'avatar.upload')}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            aria-label={t('avatar.upload')}
            disabled={pending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void upload(file);
            }}
          />
        </label>
        {user.avatarUrl && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('avatar.remove')}
            disabled={pending}
            onClick={async () => {
              setPending(true);
              setError('');
              try {
                update(await resources.deleteAvatar());
              } catch (error) {
                setError(errorMessage(error));
              } finally {
                setPending(false);
              }
            }}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t('avatar.hint')}</p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
