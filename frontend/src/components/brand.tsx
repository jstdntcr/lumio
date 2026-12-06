import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useSession } from '@/features/auth/store';

export function Brand() {
  const { t } = useTranslation();
  const user = useSession((state) => state.user);

  return (
    <Link
      to={user ? (user.role === 'admin' ? '/admin' : '/dashboard') : '/'}
      className="inline-flex min-h-11 items-center gap-3 font-serif text-2xl font-extrabold"
      aria-label={t('Lumio — главная')}
    >
      <span aria-hidden className="size-5 rounded-full bg-primary" />
      Lumio
    </Link>
  );
}
