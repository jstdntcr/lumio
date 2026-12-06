import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { resources } from '@/api/resources';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { LoadingState, ErrorState, EmptyState } from '@/components/states';
import { EntityId } from '@/components/entity-id';
import { Pagination } from './common';
import { errorMessage } from '@/api/client';

const entities = [
  'users',
  'tutors',
  'students',
  'subjects',
  'lessons',
  'bookings',
  'materials',
  'reviews',
  'messages',
  'recordings',
  'notifications',
];

export function AdminEntities() {
  const { t } = useTranslation();
  const [retrying, setRetrying] = useState<number | null>(null);
  const [actionError, setActionError] = useState('');
  const label = (field: string, value: string) =>
    field === 'role'
      ? t(`help.role.${value}`)
      : field === 'isActive'
        ? t(value === 'true' ? 'admin.valueTrue' : 'admin.valueFalse')
        : field === 'type'
          ? t(`materials.${value}`)
          : t(`entityStates.${value}`, { defaultValue: value });
  const [params, setParams] = useSearchParams();
  const entity = entities.includes(params.get('entity') || '') ? params.get('entity')! : 'users';
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(params));
  const query = useQuery({
    queryKey: ['private', 'admin', 'entities', params.toString()],
    queryFn: ({ signal }) =>
      resources.adminEntities({ ...Object.fromEntries(params), entity }, signal),
  });
  const fields = query.data?.filters || ['id'];
  useEffect(() => setDraft(Object.fromEntries(params)), [params.toString()]);
  function reset(entity: string) {
    setDraft({ entity });
    setParams({ entity });
  }
  return (
    <div className="space-y-5">
      <Select
        aria-label={t('admin.entity')}
        value={entity}
        onValueChange={reset}
        options={entities.map((value) => ({ value, label: t(`entities.${value}`) }))}
      />
      <Form
        className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const next = Object.fromEntries(
            Object.entries(draft).filter(
              ([key, value]) => value && ['search', ...fields].includes(key)
            )
          );
          setParams({ ...next, entity });
        }}
      >
        <div className="field">
          <label className="label" htmlFor="entity-search">
            {t('admin.search')}
          </label>
          <Input
            id="entity-search"
            maxLength={120}
            value={draft.search || ''}
            onChange={(event) => setDraft({ ...draft, search: event.target.value })}
          />
        </div>
        {fields.map((field) => (
          <div key={field} className="field">
            <label className="label" htmlFor={`entity-${field}`}>
              {t(`entityFields.${field}`, { defaultValue: field })}
            </label>
            {query.data?.options?.[field] ? (
              <Select
                id={`entity-${field}`}
                value={draft[field] || ''}
                onValueChange={(value) => setDraft({ ...draft, [field]: value })}
                options={[
                  { value: '', label: t('admin.allValues') },
                  ...query.data.options[field].map((value) => ({
                    value,
                    label: label(field, value),
                  })),
                ]}
              />
            ) : (
              <Input
                id={`entity-${field}`}
                maxLength={64}
                value={draft[field] || ''}
                pattern={
                  field === 'id' && ['messages', 'reviews', 'recordings'].includes(entity)
                    ? '[a-fA-F0-9]{24}'
                    : /Id$/.test(field) || field === 'id' || field === 'grade'
                      ? '[0-9]+'
                      : undefined
                }
                onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
              />
            )}
          </div>
        ))}
        <div className="flex gap-2">
          <Button type="submit">{t('Найти')}</Button>
          <Button variant="secondary" onClick={() => reset(entity)}>
            {t('polish.clearFilters')}
          </Button>
        </div>
      </Form>
      {actionError && (
        <p role="alert" className="text-destructive">
          {actionError}
        </p>
      )}
      {query.isPending ? (
        <LoadingState variant="table" />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : !query.data.items.length ? (
        <EmptyState title={t('admin.noEntities')} description={t('admin.changeFilters')} />
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <caption className="sr-only">{t(`entities.${entity}`)}</caption>
              <thead>
                <tr>
                  {query.data.columns.map((key) => (
                    <th scope="col" key={key}>
                      {t(`entityFields.${key}`, { defaultValue: key })}
                    </th>
                  ))}
                  {entity === 'notifications' && <th scope="col">{t('admin.actions')}</th>}
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((row) => (
                  <tr key={String(row.id || row._id)}>
                    {query.data.columns.map((key) => (
                      <td key={key} className="max-w-xs break-words">
                        {row[key] == null ? (
                          '—'
                        ) : ['id', '_id'].includes(key) ||
                          /Id$/.test(key) ||
                          key === 'uploadedBy' ? (
                          <EntityId value={String(row[key])} />
                        ) : typeof row[key] === 'boolean' ? (
                          t(row[key] ? 'admin.valueTrue' : 'admin.valueFalse')
                        ) : ['role', 'status', 'type'].includes(key) ? (
                          label(key, String(row[key]))
                        ) : (
                          String(row[key])
                        )}
                      </td>
                    ))}
                    {entity === 'notifications' && (
                      <td>
                        {['failed', 'pending'].includes(String(row.status)) && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={retrying !== null}
                            onClick={async () => {
                              setRetrying(Number(row.id));
                              setActionError('');
                              try {
                                await resources.retryAdminNotification(Number(row.id));
                                await query.refetch();
                              } catch (error) {
                                setActionError(errorMessage(error));
                              } finally {
                                setRetrying(null);
                              }
                            }}
                          >
                            {t('admin.retryEmail')}
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            data={query.data}
            onPage={(page) =>
              setParams((previous) => {
                const next = new URLSearchParams(previous);
                next.set('offset', String((page - 1) * 20));
                return next;
              })
            }
          />
        </>
      )}
    </div>
  );
}
