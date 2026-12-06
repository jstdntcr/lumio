import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Lesson } from '@/api/types';
import { dateTime } from '@/lib/utils';
import { formatDate } from '@/i18n/dates';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const statusLabels = {
  planned: 'Запланировано',
  done: 'Завершено',
  cancelled: 'Отменено',
};

export function LessonCard({
  lesson,
  compact = false,
  featured = false,
  edit,
}: {
  lesson: Lesson;
  compact?: boolean;
  featured?: boolean;
  edit?: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Card
      className={`flex min-w-0 flex-col ${compact ? 'gap-2 p-3' : 'gap-4'} ${featured ? 'bg-transparent p-0' : ''}`}
    >
      <div className="flex flex-wrap justify-between gap-2">
        <Badge
          className={
            lesson.status === 'done'
              ? 'bg-secondary text-secondary-foreground'
              : lesson.status === 'cancelled'
                ? 'bg-muted text-muted-foreground'
                : ''
          }
        >
          {t(statusLabels[lesson.status])}
        </Badge>
        <time className="text-sm" dateTime={lesson.scheduledAt}>
          {compact
            ? `${formatDate(lesson.scheduledAt, 'time')} – ${formatDate(new Date(Date.parse(lesson.scheduledAt) + lesson.durationMinutes * 60000), 'time')}`
            : dateTime(lesson.scheduledAt)}
        </time>
      </div>
      <h2
        className={
          compact ? 'break-words font-sans text-base font-semibold' : 'section-title break-words'
        }
      >
        {lesson.topic}
      </h2>
      <p className="text-sm text-muted-foreground">
        {lesson.subject?.name || t('Занятие')} · {lesson.tutor?.name || t('Репетитор')}
      </p>
      <p className="break-words text-sm text-muted-foreground">
        {lesson.students.map((student) => student.name).join(', ')} · {lesson.durationMinutes}{' '}
        {t('мин.')}
      </p>
      {(!featured || edit) && (
        <div className="mt-auto flex flex-wrap gap-2">
          {!featured && (
            <Button
              variant="secondary"
              size="sm"
              className={compact ? 'max-w-full px-2 text-xs whitespace-normal' : ''}
              asChild
            >
              <Link to={`/lessons/${lesson.id}`}>{t('Подробнее')}</Link>
            </Button>
          )}
          {edit && (
            <Button
              variant="ghost"
              size="sm"
              className={compact ? 'max-w-full px-2 text-xs whitespace-normal' : ''}
              onClick={edit}
            >
              {t('cab.editLesson')}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
