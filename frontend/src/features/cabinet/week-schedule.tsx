import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, CalendarCheck } from 'lucide-react';
import type { Lesson } from '@/api/types';
import { formatDate } from '@/i18n/dates';
import { Button } from '@/components/ui/button';
import { LessonCard } from './lesson-card';
import { addDays, dayKey, weekStart } from './dates';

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
    <div className="grid max-w-full grid-cols-[2.75rem_minmax(0,1fr)_2.75rem_2.75rem] items-center gap-2">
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
      <Button
        variant="secondary"
        size="icon"
        aria-label={t('cab.currentWeek')}
        title={t('cab.currentWeek')}
        onClick={() => onChange(weekStart())}
      >
        <CalendarCheck aria-hidden />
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
      <div className="grid gap-3" aria-label={t('cab.weekSchedule')}>
        {Array.from({ length: 7 }, (_, index) => {
          const date = addDays(start, index);
          const today = dayKey(date) === dayKey(new Date());
          const items = lessons.filter((lesson) => dayKey(lesson.scheduledAt) === dayKey(date));

          return (
            <section
              key={index}
              aria-label={formatDate(date, 'date')}
              className={`grid min-w-0 gap-4 rounded-md border p-4 md:grid-cols-[11rem_minmax(0,1fr)] ${today ? 'border-primary bg-primary/5' : 'border-border bg-card/30'}`}
            >
              <div>
                <h3 className="font-sans text-base font-semibold">{formatDate(date, 'date')}</h3>
                {today && (
                  <p className="text-sm font-semibold text-accent-foreground">{t('cab.today')}</p>
                )}
              </div>
              <div className="grid min-w-0 gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                {items.length ? (
                  [...items]
                    .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
                    .map((lesson) => (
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
              </div>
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
