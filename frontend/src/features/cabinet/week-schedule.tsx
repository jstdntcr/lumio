import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Lesson } from '@/api/types';
import { formatDate } from '@/i18n/dates';
import { Button } from '@/components/ui/button';
import { LessonCard } from './lesson-card';
import { addDays, dayKey } from './dates';

export function WeekControls({
  start,
  onChange,
}: {
  start: Date;
  onChange: (start: Date) => void;
}) {
  const { t } = useTranslation();
  const short = (date: Date) => formatDate(date, 'date').replace(/^[^,]+,\s*/, '');

  return (
    <div className="grid max-w-full grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-2">
      <Button
        variant="secondary"
        size="icon"
        aria-label={t('cab.previousWeek')}
        onClick={() => onChange(addDays(start, -7))}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-0 text-center text-sm font-semibold">
        {short(start)} — {short(addDays(start, 6))}
      </span>
      <Button
        variant="secondary"
        size="icon"
        aria-label={t('cab.nextWeek')}
        onClick={() => onChange(addDays(start, 7))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

export function WeekSchedule({
  start,
  lessons,
  total = lessons.length,
  onEdit,
}: {
  start: Date;
  lessons: Lesson[];
  total?: number;
  onEdit?: (lesson: Lesson) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="space-y-3">
      <div
        className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7"
        aria-label={t('cab.weekSchedule')}
      >
        {Array.from({ length: 7 }, (_, index) => {
          const date = addDays(start, index);
          const today = dayKey(date) === dayKey(new Date());
          const items = lessons.filter((lesson) => dayKey(lesson.scheduledAt) === dayKey(date));

          return (
            <section
              key={index}
              aria-label={formatDate(date, 'date')}
              className={`min-w-0 space-y-3 border-t-2 pt-3 ${today ? 'border-primary' : 'border-border'}`}
            >
              <h3 className="font-sans text-sm font-semibold">{formatDate(date, 'date')}</h3>
              {items.length ? (
                items.map((lesson) => (
                  <LessonCard
                    key={lesson.id}
                    lesson={lesson}
                    compact
                    edit={onEdit ? () => onEdit(lesson) : undefined}
                  />
                ))
              ) : (
                <p className="py-3 text-sm text-muted-foreground">{t('cab.freeDay')}</p>
              )}
            </section>
          );
        })}
      </div>
      {total > lessons.length && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('cab.partialWeek', { shown: lessons.length, total })}
        </p>
      )}
    </div>
  );
}
