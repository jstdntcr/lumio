import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import type { Page, Role } from '@/api/types';
import { errorMessage } from '@/api/client';
import { queryClient } from '@/lib/query-client';
import { Button } from '@/components/ui/button';
export { FormDialog as AdminDialog } from '@/components/form-dialog';

export const roleLabels: Record<Role, string> = {
  admin: 'Администратор',
  tutor: 'Репетитор',
  student: 'Ученик',
  parent: 'Родитель',
};

export const roles = Object.keys(roleLabels) as Role[];

export function refreshAdmin() {
  void queryClient.invalidateQueries({ queryKey: ['private'] });

  for (const name of ['subjects', 'tutors', 'tutor-options', 'landing'])
    void queryClient.invalidateQueries({ queryKey: ['public', name] });
}

const errors: Record<string, string> = {
  ADMIN_INVALID_INPUT: 'admin.invalid',
  ADMIN_STALE_RECORD: 'admin.stale',
  ADMIN_SELF_PROTECTED: 'admin.selfProtected',
  ADMIN_LAST_ADMIN: 'admin.lastAdmin',
  SUBJECT_IN_USE: 'admin.subjectInUse',
  SUBJECT_DUPLICATE: 'admin.subjectDuplicate',
  ADMIN_NOT_FOUND: 'admin.notFound',
};

export function useAdminError() {
  const { t } = useTranslation();

  return (error: unknown) =>
    axios.isAxiosError(error) && errors[error.response?.data?.code]
      ? t(errors[error.response?.data?.code])
      : errorMessage(error);
}

export function useAdminList() {
  const [params, setParams] = useSearchParams();
  const search = (params.get('q') || '').slice(0, 120);
  const [draft, setDraft] = useState(search);
  const page = /^[1-9]\d*$/.test(params.get('page') || '')
    ? Math.min(50001, Number(params.get('page')))
    : 1;
  const patch = useCallback(
    (changes: Record<string, string | undefined>, reset = true) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);

          for (const [key, value] of Object.entries(changes))
            if (value) next.set(key, value);
            else next.delete(key);

          if (reset) next.delete('page');

          return next;
        },
        { replace: true }
      ),
    [setParams]
  );

  useEffect(() => setDraft(search), [search]);
  useEffect(() => {
    if (draft === search) return;

    const timer = setTimeout(() => patch({ q: draft.trim() }), 300);

    return () => clearTimeout(timer);
  }, [draft, search, patch]);

  return {
    params,
    patch,
    search,
    draft,
    setDraft,
    page,
    list: { search, limit: 20, offset: (page - 1) * 20 },
  };
}

export function useClampPage(
  data: Pick<Page<unknown>, 'total' | 'offset' | 'limit'> | undefined,
  patch: ReturnType<typeof useAdminList>['patch']
) {
  useEffect(() => {
    if (data && data.offset > 0 && data.offset >= data.total)
      patch({ page: String(Math.max(1, Math.ceil(data.total / data.limit))) }, false);
  }, [data?.total, data?.offset, data?.limit, patch]);
}

export function Pagination({
  data,
  onPage,
}: {
  data: Pick<Page<unknown>, 'total' | 'offset' | 'limit'>;
  onPage: (page: number) => void;
}) {
  const { t } = useTranslation();
  const page = Math.floor(data.offset / data.limit) + 1;

  return (
    <nav
      aria-label={t('admin.pagination')}
      className="flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted-foreground" role="status">
        {t('admin.range', {
          from: data.total ? data.offset + 1 : 0,
          to: Math.min(data.total, data.offset + data.limit),
          total: data.total,
        })}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          {t('admin.previous')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={data.offset + data.limit >= data.total}
          onClick={() => onPage(page + 1)}
        >
          {t('admin.next')}
        </Button>
      </div>
    </nav>
  );
}
