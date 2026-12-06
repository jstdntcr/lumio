import { SecurityPanel } from '@/features/auth/security-panel';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { resources } from '@/api/resources';
import { PageHeader, LoadingState, ErrorState } from '@/components/states';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { PreferenceControls } from '@/components/preferences';
import { useSession } from '@/features/auth/store';
import { ProfileForm } from '@/features/cabinet/profile-form';

export default function ProfilePage() {
  const { t } = useTranslation();
  const user = useSession((state) => state.user)!;
  const query = useQuery({
    queryKey: ['private', 'profile'],
    queryFn: ({ signal }) => resources.profile(signal),
  });
  const subjects = useQuery({
    queryKey: ['public', 'subjects'],
    queryFn: ({ signal }) => resources.subjects(signal),
    enabled: user.role === 'tutor',
  });

  return (
    <>
      <PageHeader title={t('Профиль')} description={t('Данные вашего аккаунта.')} />
      <Card className="space-y-4">
        <Avatar name={user.name || user.email} url={user.avatarUrl} />
        <dl className="flex flex-wrap gap-x-12 gap-y-4">
          <div>
            <dt className="text-sm text-muted-foreground">Email</dt>
            <dd className="break-words font-semibold">{user.email}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">{t('Роль')}</dt>
            <dd className="font-semibold">
              {t(
                {
                  student: 'Ученик',
                  tutor: 'Репетитор',
                  parent: 'Родитель',
                  admin: 'Администратор',
                }[user.role]
              )}
            </dd>
          </div>
        </dl>
        <PreferenceControls />
      </Card>
      {query.isPending || (user.role === 'tutor' && subjects.isPending) ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : subjects.isError ? (
        <ErrorState retry={() => void subjects.refetch()} />
      ) : (
        <ProfileForm key={user.id} data={query.data!} subjects={subjects.data || []} />
      )}
      <SecurityPanel />
    </>
  );
}
