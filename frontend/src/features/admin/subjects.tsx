import { EntityId } from '@/components/entity-id';
import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AdminSubject } from '@/api/types';
import { resources } from '@/api/resources';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import {
  AdminDialog,
  Pagination,
  refreshAdmin,
  useAdminError,
  useAdminList,
  useClampPage,
} from './common';
const icons = [
  'book',
  'calculator',
  'atom',
  'leaf',
  'landmark',
  'languages',
  'flask',
  'code',
  'globe',
];

function SubjectEditor({
  subject,
  remove,
  onClose,
}: {
  subject?: AdminSubject;
  remove?: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const error = useAdminError();
  const lock = useRef(false);
  const [name, setName] = useState(subject?.name || '');
  const [description, setDescription] = useState(subject?.description || '');
  const [icon, setIcon] = useState(subject?.iconName || 'book');
  const mutation = useMutation({
    mutationFn: () =>
      remove
        ? resources.deleteAdminSubject(subject!.id)
        : resources.saveAdminSubject(subject?.id, {
            name: name.trim(),
            description: description.trim() || null,
            iconName: icon,
            expectedUpdatedAt: subject?.updatedAt,
          }),
    onSuccess: () => {
      refreshAdmin();
      onClose();
    },
  });

  async function save(e: FormEvent) {
    e.preventDefault();

    if (lock.current) return;

    lock.current = true;

    try {
      await mutation.mutateAsync();
    } catch {
    } finally {
      lock.current = false;
    }
  }

  return (
    <AdminDialog
      title={t(remove ? 'admin.deleteSubject' : subject ? 'admin.editSubject' : 'admin.addSubject')}
      description={t(remove ? 'admin.deleteSubjectHint' : 'admin.subjectHint')}
      pending={mutation.isPending}
      onClose={onClose}
    >
      <Form onSubmit={save} className="space-y-4" aria-busy={mutation.isPending}>
        {remove ? (
          <p className="break-words font-semibold">{subject!.name}</p>
        ) : (
          <>
            <div className="field">
              <label className="label" htmlFor="admin-subject-name">
                {t('admin.subjectName')}
              </label>
              <Input
                id="admin-subject-name"
                required
                maxLength={255}
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="admin-subject-description">
                {t('admin.description')}
              </label>
              <Textarea
                id="admin-subject-description"
                rows={4}
                maxLength={5000}
                className="rounded-md border bg-background p-3"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="admin-subject-icon">
                {t('admin.icon')}
              </label>
              <Select
                id="admin-subject-icon"
                value={icon}
                onValueChange={setIcon}
                disabled={mutation.isPending}
                options={[...new Set([...icons, icon])].map((value) => ({
                  value,
                  label: t(icons.includes(value) ? `admin.icon.${value}` : 'admin.icon.current'),
                }))}
              />
            </div>
          </>
        )}
        {mutation.isError && (
          <p role="alert" className="text-destructive">
            {error(mutation.error)}
          </p>
        )}
        <div className="flex justify-end">
          <Button
            type="submit"
            variant={remove ? 'destructive' : 'default'}
            disabled={mutation.isPending}
          >
            {t(mutation.isPending ? 'cab.saving' : remove ? 'admin.delete' : 'cab.save')}
          </Button>
        </div>
      </Form>
    </AdminDialog>
  );
}

export function AdminSubjects() {
  const { t } = useTranslation();
  const state = useAdminList();
  const [editor, setEditor] = useState<{
    subject?: AdminSubject;
    remove?: boolean;
  } | null>(null);
  const query = useQuery({
    queryKey: ['private', 'admin', 'subjects', state.list],
    queryFn: ({ signal }) => resources.adminSubjects(state.list, signal),
  });

  useClampPage(query.data, state.patch);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="field min-w-0 flex-1">
          <label className="label" htmlFor="admin-subject-search">
            {t('admin.subjectSearch')}
          </label>
          <Input
            id="admin-subject-search"
            type="search"
            value={state.draft}
            maxLength={120}
            onChange={(e) => state.setDraft(e.target.value)}
          />
        </div>
        <Button onClick={() => setEditor({})}>{t('admin.addSubject')}</Button>
      </div>
      <p className="text-sm text-muted-foreground">{t('admin.subjectProtection')}</p>
      {query.isPending ? (
        <LoadingState variant="table" />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.items.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table min-w-[42rem]">
                <caption className="sr-only">{t('admin.subjects')}</caption>
                <thead>
                  <tr>
                    {['subjectName', 'description', 'usage', 'actions'].map((key) => (
                      <th key={key} scope="col">
                        {t(`admin.${key}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((subject) => {
                    const used = Object.values(subject.usage).some(Boolean);

                    return (
                      <tr key={subject.id}>
                        <td className="font-semibold break-words">
                          <span>{subject.name}</span>
                          <br />
                          <EntityId value={subject.id} />
                        </td>
                        <td className="max-w-xs break-words whitespace-pre-wrap">
                          {subject.description || '—'}
                        </td>
                        <td className="text-sm">{t('admin.subjectUsage', subject.usage)}</td>
                        <td>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variant="secondary"
                              size="sm"
                              aria-label={`${t('admin.editSubject')}: ${subject.name}`}
                              onClick={() => setEditor({ subject })}
                            >
                              {t('admin.edit')}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={used}
                              title={used ? t('admin.subjectInUse') : undefined}
                              aria-label={`${t('admin.deleteSubject')}: ${subject.name}`}
                              onClick={() => setEditor({ subject, remove: true })}
                            >
                              {t('admin.delete')}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('admin.noSubjects')} description={t('admin.changeFilters')} />
          )}
          <Pagination
            data={query.data}
            onPage={(page) => state.patch({ page: String(page) }, false)}
          />
        </>
      )}
      {editor && (
        <SubjectEditor
          subject={editor.subject}
          remove={editor.remove}
          onClose={() => setEditor(null)}
        />
      )}
    </div>
  );
}
