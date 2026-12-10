import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { resources } from '@/api/resources';
import type { Lesson, User } from '@/api/types';
import { useSession } from '@/features/auth/store';
import { dateTime, displayName } from '@/lib/utils';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { useLessonRoom } from '@/features/lesson-room/use-room';
import { VideoPanel } from '@/features/lesson-room/video-panel';
import { ChatPanel } from '@/features/lesson-room/chat-panel';
import { LessonMaterials } from '@/features/lesson-room/materials-panel';
import { AssistantPanel } from '@/features/lesson-room/assistant-panel';
import { BoardPanel } from '@/features/lesson-room/board-panel';
import { HomeworkPanel } from '@/features/lesson-room/homework-panel';
import { QuizPanel } from '@/features/lesson-room/quiz-panel';
import { statusLabels } from '@/features/cabinet/lesson-card';

function RoomView({ lesson, user }: { lesson: Lesson; user: User }) {
  const { t } = useTranslation();
  const { client, state } = useLessonRoom(lesson.id);
  const participant = user.role === 'tutor' || user.role === 'student';

  if (state.connection === 'forbidden')
    return <ErrorState message={t('room.accessRevoked')} retry={() => window.location.reload()} />;

  return (
    <>
      {participant && (
        <nav aria-label={t('lesson.tools')} className="flex flex-wrap gap-2">
          {(
            [
              ['board', 'board.title'],
              ['homework', 'hw.title'],
              ['quizzes', 'quiz.title'],
            ] as const
          ).map(([id, label]) => (
            <a
              key={id}
              href={`#lesson-${id}`}
              className="inline-flex min-h-11 items-center rounded-md border border-control bg-card px-3 text-sm font-semibold hover:bg-muted"
            >
              {t(label)}
            </a>
          ))}
        </nav>
      )}
      <div className="lesson-room-grid">
        <div className="min-w-0 space-y-5">
          <VideoPanel
            client={client}
            state={state}
            role={user.role}
            name={displayName(user)}
            planned={lesson.status === 'planned'}
          />
          {participant && (
            <BoardPanel
              lessonId={lesson.id}
              userId={user.id}
              tutor={user.role === 'tutor'}
              editable={
                lesson.status === 'planned' &&
                state.active &&
                state.canPublish &&
                !state.requesting &&
                state.connection === 'connected'
              }
              planned={lesson.status === 'planned'}
            />
          )}
        </div>
        <ChatPanel lessonId={lesson.id} user={user} state={state} />
      </div>
      {participant && <HomeworkPanel lesson={lesson} user={user} />}
      {participant && <QuizPanel lesson={lesson} user={user} />}
      <AssistantPanel lesson={lesson} user={user} client={client} state={state} />
      <LessonMaterials lesson={lesson} user={user} />
      <Card className="grid gap-5 md:grid-cols-2">
        <div>
          <h2 className="section-title">{t('Преподаватель')}</h2>
          <p className="mt-2">{lesson.tutor?.name || t('Не указан')}</p>
        </div>
        <div>
          <h2 className="section-title">{t('Участники')}</h2>
          <ul className="mt-2 list-inside list-disc">
            {lesson.students.map((student) => (
              <li key={student.id}>{student.name}</li>
            ))}
          </ul>
        </div>
        {lesson.notes && (
          <div className="md:col-span-2">
            <h2 className="section-title">{t('Итоги занятия')}</h2>
            <p className="mt-2 break-words whitespace-pre-wrap">{lesson.notes}</p>
          </div>
        )}
      </Card>
    </>
  );
}

export default function LessonPage() {
  const { t } = useTranslation();
  const user = useSession((state) => state.user)!;
  const id = Number(useParams().id);
  const valid = Number.isSafeInteger(id) && id > 0;
  const query = useQuery({
    queryKey: ['private', 'lesson', id],
    queryFn: ({ signal }) => resources.lesson(id, signal),
    enabled: valid,
    refetchInterval: 30000,
  });

  if (!valid)
    return (
      <EmptyState
        title={t('Неверный адрес занятия')}
        description={t('Откройте занятие из своего расписания.')}
      />
    );

  if (query.isPending) return <LoadingState />;

  if (query.isError) return <ErrorState retry={() => void query.refetch()} />;

  const lesson = query.data;

  return (
    <>
      <Link
        to="/lessons"
        className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline"
      >
        {t('Все занятия')}
      </Link>
      <PageHeader
        title={lesson.topic}
        description={`${dateTime(lesson.scheduledAt)} · ${lesson.durationMinutes} ${t('мин.')}`}
      />
      <Badge>{t(statusLabels[lesson.status])}</Badge>
      <RoomView key={lesson.id} lesson={lesson} user={user} />
    </>
  );
}
