import { EntityId } from '@/components/entity-id';
import { Form } from '@/components/ui/form';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AdminUser, Role } from '@/api/types';
import { resources } from '@/api/resources';
import { useSession } from '@/features/auth/store';
import { dateTime, displayName } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import {
  AdminDialog,
  Pagination,
  refreshAdmin,
  roleLabels,
  roles,
  useAdminError,
  useAdminList,
  useClampPage,
} from './common';

function UserEditor({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { t } = useTranslation();
  const error = useAdminError();
  const me = useSession((s) => s.user)!;
  const self = user.id === me.id;
  const lock = useRef(false);
  const [name, setName] = useState(displayName(user));
  const [role, setRole] = useState<Role>(user.role);
  const [active, setActive] = useState(user.isActive);
  const [confirm, setConfirm] = useState(false);
  const sensitive = role !== user.role || active !== user.isActive;
  const mutation = useMutation({
    mutationFn: () =>
      resources.updateAdminUser(user.id, {
        name: name.trim(),
        role,
        isActive: active,
        expectedUpdatedAt: user.updatedAt,
      }),
    onSuccess: (updated) => {
      if (self)
        useSession.setState((s) => ({
          user: s.user ? { ...s.user, name: updated.name } : null,
        }));

      refreshAdmin();
      onClose();
    },
  });

  async function save(e: FormEvent) {
    e.preventDefault();

    if (lock.current) return;

    if (sensitive && !confirm) {
      setConfirm(true);

      return;
    }

    lock.current = true;

    try {
      await mutation.mutateAsync();
    } catch {
      /* Keep the draft and error. */
    } finally {
      lock.current = false;
    }
  }

  return (
    <AdminDialog
      title={t(confirm ? 'admin.confirmChange' : 'admin.editUser')}
      description={confirm ? t('admin.accessChangeHint') : user.email}
      pending={mutation.isPending}
      onClose={onClose}
    >
      <Form onSubmit={save} className="space-y-4" aria-busy={mutation.isPending}>
        {confirm ? (
          <div className="space-y-3">
            <p className="font-semibold break-words">
              {name} · {user.email}
            </p>
            <p>
              {t(roleLabels[user.role])} → {t(roleLabels[role])}
            </p>
            <p>{t(active ? 'admin.active' : 'admin.blocked')}</p>
            {['admin', 'tutor'].includes(role) && <p className="text-sm">{t('admin.mfaHint')}</p>}
          </div>
        ) : (
          <>
            <div className="field">
              <label className="label" htmlFor="admin-user-name">
                {t('admin.name')}
              </label>
              <Input
                id="admin-user-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={255}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="admin-user-role">
                {t('admin.role')}
              </label>
              <Select
                id="admin-user-role"
                value={role}
                onValueChange={(value) => setRole(value as Role)}
                disabled={self || mutation.isPending}
                options={roles.map((value) => ({
                  value,
                  label: t(roleLabels[value]),
                }))}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="admin-user-active">
                {t('admin.accountStatus')}
              </label>
              <Select
                id="admin-user-active"
                value={String(active)}
                onValueChange={(value) => setActive(value === 'true')}
                disabled={self || mutation.isPending}
                options={[
                  { value: 'true', label: t('admin.active') },
                  { value: 'false', label: t('admin.blocked') },
                ]}
              />
            </div>
            {self && <p className="text-sm text-muted-foreground">{t('admin.selfHint')}</p>}
          </>
        )}
        {mutation.isError && (
          <p role="alert" className="text-destructive">
            {error(mutation.error)}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {confirm && (
            <Button
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => setConfirm(false)}
            >
              {t('Назад')}
            </Button>
          )}
          <Button type="submit" disabled={mutation.isPending}>
            {t(mutation.isPending ? 'cab.saving' : confirm ? 'cab.confirm' : 'cab.save')}
          </Button>
        </div>
      </Form>
    </AdminDialog>
  );
}

export function AdminUsers() {
  const { t } = useTranslation();
  const state = useAdminList();
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const role = roles.includes(state.params.get('role') as Role) ? state.params.get('role')! : '';
  const active = ['true', 'false'].includes(state.params.get('active') || '')
    ? state.params.get('active')!
    : '';
  const filters = {
    ...state.list,
    role: role || undefined,
    active: active || undefined,
  };
  const query = useQuery({
    queryKey: ['private', 'admin', 'users', filters],
    queryFn: ({ signal }) => resources.adminUsers(filters, signal),
  });

  useClampPage(query.data, state.patch);

  return (
    <div className="space-y-5">
      <div className="grid items-end gap-3 md:grid-cols-[minmax(0,1fr)_13rem_13rem]">
        <div className="field">
          <label className="label" htmlFor="admin-user-search">
            {t('admin.userSearch')}
          </label>
          <Input
            id="admin-user-search"
            type="search"
            value={state.draft}
            maxLength={120}
            onChange={(e) => state.setDraft(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-role-filter">
            {t('admin.roleFilter')}
          </label>
          <Select
            id="admin-role-filter"
            value={role}
            onValueChange={(value) => state.patch({ role: value })}
            options={[
              { value: '', label: t('admin.allRoles') },
              ...roles.map((value) => ({ value, label: t(roleLabels[value]) })),
            ]}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-active-filter">
            {t('admin.statusFilter')}
          </label>
          <Select
            id="admin-active-filter"
            value={active}
            onValueChange={(value) => state.patch({ active: value })}
            options={[
              { value: '', label: t('admin.allStatuses') },
              { value: 'true', label: t('admin.active') },
              { value: 'false', label: t('admin.blocked') },
            ]}
          />
        </div>
      </div>
      {query.isPending ? (
        <LoadingState variant="table" />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.items.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table min-w-[48rem]">
                <caption className="sr-only">{t('admin.users')}</caption>
                <thead>
                  <tr>
                    {['user', 'role', 'accountStatus', 'mfa', 'registered', 'actions'].map(
                      (key) => (
                        <th key={key} scope="col">
                          {t(`admin.${key}`)}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <p className="font-semibold break-words">{displayName(user)}</p>
                        <EntityId value={user.id} />
                        <p className="break-all text-sm text-muted-foreground">{user.email}</p>
                      </td>
                      <td>{t(roleLabels[user.role])}</td>
                      <td>
                        <Badge className={user.isActive ? '' : 'bg-muted text-muted-foreground'}>
                          {t(user.isActive ? 'admin.active' : 'admin.blocked')}
                        </Badge>
                      </td>
                      <td>
                        {t(
                          user.mfaEnabled
                            ? 'admin.mfaEnabled'
                            : ['admin', 'tutor'].includes(user.role)
                              ? 'admin.mfaPending'
                              : 'admin.mfaOptional'
                        )}
                      </td>
                      <td>
                        <time dateTime={user.createdAt}>{dateTime(user.createdAt)}</time>
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          size="sm"
                          aria-label={`${t('admin.editUser')}: ${user.email}`}
                          onClick={() => setEditing(user)}
                        >
                          {t('admin.edit')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('admin.noUsers')} description={t('admin.changeFilters')} />
          )}
          <Pagination
            data={query.data}
            onPage={(page) => state.patch({ page: String(page) }, false)}
          />
        </>
      )}
      {editing && <UserEditor key={editing.id} user={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
