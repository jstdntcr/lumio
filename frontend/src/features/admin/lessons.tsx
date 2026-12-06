import { EntityId } from '@/components/entity-id';
import { Form } from '@/components/ui/form';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Lesson } from '@/api/types';
import { resources } from '@/api/resources';
import { dateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { statusLabels } from '@/features/cabinet/lesson-card';
import {
  AdminDialog,
  Pagination,
  refreshAdmin,
  useAdminError,
  useAdminList,
  useClampPage,
} from './common';
const statuses = Object.keys(statusLabels) as Lesson['status'][];

function LessonStatusEditor({ lesson, onClose }: { lesson: Lesson; onClose: () => void }) {
  const { t } = useTranslation();
  const error = useAdminError();
  const lock = useRef(false);
  const [status, setStatus] = useState<Lesson['status']>(lesson.status);
  const mutation = useMutation({
    mutationFn: () => resources.adminLessonStatus(lesson, status),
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
      title={t('admin.lessonStatus')}
      description={t('admin.lessonStatusHint')}
      pending={mutation.isPending}
      onClose={onClose}
    >
      <Form onSubmit={save} className="space-y-4" aria-busy={mutation.isPending}>
        <p className="break-words font-semibold">{lesson.topic}</p>
        <p className="text-sm">
          {lesson.tutor?.name} · {lesson.students.map((student) => student.name).join(', ')}
        </p>
        <div className="field">
          <label className="label" htmlFor="admin-new-status">
            {t('admin.newStatus')}
          </label>
          <Select
            id="admin-new-status"
            value={status}
            onValueChange={(value) => setStatus(value as Lesson['status'])}
            options={statuses.map((value) => ({
              value,
              label: t(statusLabels[value]),
            }))}
            disabled={mutation.isPending}
          />
        </div>
        {mutation.isError && (
          <p role="alert" className="text-destructive">
            {error(mutation.error)}
          </p>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={mutation.isPending || status === lesson.status}>
            {t(mutation.isPending ? 'cab.saving' : 'cab.confirm')}
          </Button>
        </div>
      </Form>
    </AdminDialog>
  );
}

function dateBound(value: string, end = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;

  const date = new Date(value + 'T00:00:00');

  if (Number.isNaN(+date)) return;

  if (end) date.setDate(date.getDate() + 1);

  return date.toISOString();
}

export function AdminLessons() {
  const { t } = useTranslation();
  const state = useAdminList();
  const [editing, setEditing] = useState<Lesson | null>(null);
  const status = statuses.includes(state.params.get('status') as Lesson['status'])
    ? state.params.get('status')!
    : '';
  const subjectId = /^[1-9]\d*$/.test(state.params.get('subject') || '')
    ? state.params.get('subject')!
    : '';
  const from = state.params.get('from') || '';
  const to = state.params.get('to') || '';
  const invalid =
    (!!from && !dateBound(from)) || (!!to && !dateBound(to)) || (!!from && !!to && from > to);
  const filters = {
    ...state.list,
    status: status || undefined,
    subjectId: subjectId || undefined,
    from: dateBound(from),
    to: dateBound(to, true),
  };
  const query = useQuery({
    queryKey: ['private', 'admin', 'lessons', filters],
    queryFn: ({ signal }) => resources.adminLessons(filters, signal),
    enabled: !invalid,
  });

  useClampPage(query.data, state.patch);

  const subjects = useQuery({
    queryKey: ['public', 'subjects'],
    queryFn: ({ signal }) => resources.subjects(signal),
  });

  return (
    <div className="space-y-5">
      <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="field sm:col-span-2">
          <label className="label" htmlFor="admin-lesson-search">
            {t('admin.lessonSearch')}
          </label>
          <Input
            id="admin-lesson-search"
            type="search"
            maxLength={120}
            value={state.draft}
            onChange={(e) => state.setDraft(e.target.value)}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-lesson-status">
            {t('admin.lessonStatusFilter')}
          </label>
          <Select
            id="admin-lesson-status"
            value={status}
            onValueChange={(value) => state.patch({ status: value })}
            options={[
              { value: '', label: t('admin.allStatuses') },
              ...statuses.map((value) => ({
                value,
                label: t(statusLabels[value]),
              })),
            ]}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-lesson-subject">
            {t('admin.subjectFilter')}
          </label>
          <Select
            id="admin-lesson-subject"
            value={subjectId}
            onValueChange={(value) => state.patch({ subject: value })}
            disabled={subjects.isPending || subjects.isError}
            options={[
              { value: '', label: t('admin.allSubjects') },
              ...(subjects.data || []).map((subject) => ({
                value: String(subject.id),
                label: subject.name,
              })),
              ...(subjectId && !subjects.data?.some((s) => s.id === Number(subjectId))
                ? [{ value: subjectId, label: t('admin.selectedSubject') }]
                : []),
            ]}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-lesson-from">
            {t('admin.from')}
          </label>
          <Input
            id="admin-lesson-from"
            type="date"
            value={from}
            onChange={(e) => state.patch({ from: e.target.value })}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="admin-lesson-to">
            {t('admin.to')}
          </label>
          <Input
            id="admin-lesson-to"
            type="date"
            value={to}
            onChange={(e) => state.patch({ to: e.target.value })}
          />
        </div>
      </div>
      {subjects.isError && (
        <p role="alert">
          {t('admin.subjectLoadError')}{' '}
          <Button variant="ghost" size="sm" onClick={() => void subjects.refetch()}>
            {t('Повторить')}
          </Button>
        </p>
      )}
      {invalid ? (
        <p role="alert" className="text-destructive">
          {t('admin.invalidDates')}
        </p>
      ) : query.isPending ? (
        <LoadingState variant="table" />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.items.length ? (
            <div className="admin-table-wrap">
              <table className="admin-table min-w-[50rem]">
                <caption className="sr-only">{t('admin.lessons')}</caption>
                <thead>
                  <tr>
                    {[
                      'lesson',
                      'teacher',
                      'participants',
                      'when',
                      'lessonStatusFilter',
                      'actions',
                    ].map((key) => (
                      <th key={key} scope="col">
                        {t(`admin.${key}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data.items.map((lesson) => (
                    <tr key={lesson.id}>
                      <td>
                        <p className="font-semibold break-words">{lesson.topic}</p>
                        <EntityId value={lesson.id} />
                        <p className="text-sm text-muted-foreground">
                          {lesson.subject?.name || t('cab.withoutSubject')}
                        </p>
                      </td>
                      <td className="break-words">{lesson.tutor?.name || '—'}</td>
                      <td className="max-w-xs break-words">
                        {lesson.students.map((student) => student.name).join(', ') || '—'}
                      </td>
                      <td>
                        <time dateTime={lesson.scheduledAt}>{dateTime(lesson.scheduledAt)}</time>
                        <p className="text-sm text-muted-foreground">
                          {lesson.durationMinutes} {t('мин.')}
                        </p>
                      </td>
                      <td>
                        <Badge>{t(statusLabels[lesson.status])}</Badge>
                      </td>
                      <td>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="secondary" size="sm" asChild>
                            <Link to={`/lessons/${lesson.id}`}>{t('Подробнее')}</Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`${t('admin.lessonStatus')}: ${lesson.topic}`}
                            onClick={() => setEditing(lesson)}
                          >
                            {t('admin.lessonStatus')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={t('admin.noLessons')} description={t('admin.changeFilters')} />
          )}
          <Pagination
            data={query.data}
            onPage={(page) => state.patch({ page: String(page) }, false)}
          />
        </>
      )}
      {editing && <LessonStatusEditor lesson={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
