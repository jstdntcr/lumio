import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { Role } from '@/api/types';
import { useSession } from './store';
import { bootstrapSession } from './session';
import { ErrorState, LoadingState } from '@/components/states';

export function RequireSession({ roles }: { roles?: Role[] }) {
  const { status, user } = useSession();
  const location = useLocation();

  if (status === 'loading')
    return (
      <main id="main-content" tabIndex={-1} className="page">
        <LoadingState />
      </main>
    );

  if (status === 'unavailable')
    return (
      <main id="main-content" tabIndex={-1} className="page">
        <ErrorState retry={() => void bootstrapSession()} />
      </main>
    );

  if (status !== 'authenticated' || !user)
    return <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />;

  if (roles && !roles.includes(user.role)) return <Navigate to="/forbidden" replace />;

  return <Outlet />;
}

export function safeReturnPath(value: unknown) {
  return typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !/^\/(login|register|auth)(\/|\?|#|$)/.test(value)
    ? value
    : '/dashboard';
}
