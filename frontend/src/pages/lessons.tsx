import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import type { Lesson, LessonFilters } from '@/api/types';
import { resources } from '@/api/resources';
import { useSession } from '@/features/auth/store';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Pagination } from '@/components/pagination';
import { LessonCard, statusLabels } from '@/features/cabinet/lesson-card';
import { WeekControls, WeekSchedule } from '@/features/cabinet/week-schedule';
import { weekStart, addDays, dayKey, dashboardRange } from '@/features/cabinet/dates';
import { LessonEditor } from '@/features/cabinet/lesson-editor';

export { statusLabels };

export default function LessonsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const role = useSession((state) => state.user!.role);
  const [editor, setEditor] = useState<Lesson | 'new' | null>(null);
  const calendar = params.get('view') === 'calendar';
  const status = params.get('status') || '';
  const order = params.get('order') === 'DESC' ? 'DESC' : 'ASC';
  const offset = Math.max(0, Number(params.get('offset')) || 0);
  const rawWeek = params.get('week');
  const date = rawWeek ? new Date(`${rawWeek}T00:00:00`) : new Date();
  const start = weekStart(Number.isFinite(+date) ? date : new Date());
  const filters: LessonFilters = {
    ...(status in statusLabels ? { status: status as Lesson['status'] } : {}),
    order,
    ...(params.get('studentId') ? { studentId: Number(params.get('studentId')) } : {}),
    ...(calendar
      ? {
          from: start.toISOString(),
          to: new Date(addDays(start, 7).getTime() - 1).toISOString(),
          limit: 100,
        }
      : {}),
  };
  const query = useQuery({
    queryKey: ['private', 'lessons', offset, filters],
    queryFn: ({ signal }) => resources.lessons(offset, signal, filters),
  });
  const range = dashboardRange(weekStart());
  const options = useQuery({
    queryKey: ['private', 'dashboard', range],
    queryFn: ({ signal }) => resources.dashboard(range, signal),
    enabled: role === 'tutor' || role === 'parent',
  });

  function change(patch: Record<string, string>) {
    setParams((current) => {
      const next = new URLSearchParams(current);

      next.delete('offset');

      for (const [key, value] of Object.entries(patch)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }

      return next;
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title={t('Занятия')} description={t('Ваше расписание и история занятий.')} />
        {options.data?.tutor && (
          <Button onClick={() => setEditor('new')}>{t('cab.createLesson')}</Button>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Select
          aria-label={t('cab.view')}
          value={calendar ? 'calendar' : 'list'}
          onValueChange={(value) => change({ view: value })}
          options={[
            { value: 'list', label: t('cab.list') },
            { value: 'calendar', label: t('cab.calendar') },
          ]}
        />
        <Select
          aria-label={t('cab.lessonStatus')}
          value={status}
          onValueChange={(value) => change({ status: value })}
          options={[
            { value: '', label: t('cab.allStatuses') },
            ...Object.entries(statusLabels).map(([value, key]) => ({
              value,
              label: t(key),
            })),
          ]}
        />
        <Select
          aria-label={t('cab.dateOrder')}
          value={order}
          onValueChange={(value) => change({ order: value })}
          options={[
            { value: 'ASC', label: t('cab.earlierFirst') },
            { value: 'DESC', label: t('cab.laterFirst') },
          ]}
        />
        {role === 'parent' && options.data && (
          <Select
            aria-label={t('cab.child')}
            value={params.get('studentId') || ''}
            onValueChange={(value) => change({ studentId: value })}
            options={[
              { value: '', label: t('cab.allChildren') },
              ...options.data.children.map((child) => ({
                value: String(child.id),
                label: child.name,
              })),
            ]}
          />
        )}
      </div>
      {calendar && (
        <WeekControls start={start} onChange={(value) => change({ week: dayKey(value) })} />
      )}
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          {query.data.items.length ? (
            calendar ? (
              <WeekSchedule
                start={start}
                lessons={query.data.items}
                total={query.data.total}
                onEdit={options.data?.tutor ? (lesson) => setEditor(lesson) : undefined}
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                {query.data.items.map((lesson) => (
                  <LessonCard
                    key={lesson.id}
                    lesson={lesson}
                    edit={options.data?.tutor ? () => setEditor(lesson) : undefined}
                  />
                ))}
              </div>
            )
          ) : (
            <EmptyState
              title={t('Занятий пока нет')}
              description={t('После подтверждения заявки занятия появятся здесь.')}
            />
          )}
          <Pagination
            {...query.data}
            onChange={(value) =>
              setParams((current) => {
                const next = new URLSearchParams(current);

                if (value) next.set('offset', String(value));
                else next.delete('offset');

                return next;
              })
            }
          />
        </>
      )}
      {options.isError && <ErrorState retry={() => void options.refetch()} />}
      {editor && options.data?.tutor && (
        <LessonEditor
          tutor={options.data.tutor}
          students={options.data.students}
          lesson={editor === 'new' ? undefined : editor}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
