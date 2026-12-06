import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { resources, recordingAudio } from '@/api/resources';
import type { Lesson, Locale, User } from '@/api/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { LessonRecorder } from './recorder';
import type { LessonRoomClient, RoomState } from './client';
const categories = [
  'topics',
  'explanations',
  'tasks',
  'questions',
  'agreements',
  'homework',
] as const;
const errorLabels: Record<string, string> = {
  AI_RATE_LIMIT: 'ai.rateLimit',
  AI_TRANSCRIPT_TOO_LONG: 'ai.tooLong',
  AI_AUDIO_EXPIRED: 'ai.expired',
  AI_NETWORK_ACCESS_DENIED: 'ai.networkDenied',
  AI_ACCESS_DENIED: 'ai.accessDenied',
  AI_MODEL_ACCESS_DENIED: 'ai.modelDenied',
  AI_INVALID_CREDENTIALS: 'ai.credentialsInvalid',
  AI_NETWORK_ERROR: 'ai.networkError',
  AI_TIMEOUT: 'ai.networkError',
};
const time = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0')}`;

function AudioPart({ lessonId, index, label }: { lessonId: number; index: number; label: string }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  const current = useRef<string | undefined>(undefined);

  useEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;

      if (current.current) URL.revokeObjectURL(current.current);
    };
  }, []);

  return (
    <div className="space-y-2">
      {url ? (
        <audio controls preload="none" src={url} aria-label={label} className="max-w-full" />
      ) : (
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError(false);
            void recordingAudio(lessonId, index)
              .then((value) => {
                if (!alive.current) {
                  URL.revokeObjectURL(value);

                  return;
                }

                current.current = value;
                setUrl(value);
              })
              .catch(() => setError(true))
              .finally(() => setBusy(false));
          }}
        >
          {t('ai.listen')} {label}
        </Button>
      )}
      {error && <p role="alert">{t('ai.actionFailed')}</p>}
    </div>
  );
}

export function AssistantPanel({
  lesson,
  user,
  client,
  state,
}: {
  lesson: Lesson;
  user: User;
  client: LessonRoomClient | null;
  state: RoomState;
}) {
  const { t, i18n } = useTranslation();
  const recorder = useRef<LessonRecorder | null>(null);
  const alive = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [local, setLocal] = useState(false);
  const query = useQuery({
    queryKey: ['private', 'recording', lesson.id],
    queryFn: ({ signal }) => resources.recording(lesson.id, signal),
    refetchInterval: 5000,
  });
  const record = query.data?.recording;
  const tutor = user.role === 'tutor';
  const [speechLanguage, setSpeechLanguage] = useState<Locale | 'auto'>('auto');

  useEffect(() => {
    setSpeechLanguage(record?.speechLanguage || 'auto');
  }, [record?.sessionId, record?.speechLanguage]);
  useLayoutEffect(() => {
    alive.current = true;

    return () => {
      alive.current = false;
      recorder.current?.dispose();
      recorder.current = null;
    };
  }, [lesson.id]);
  useEffect(() => {
    if (
      local &&
      (!state.active || state.connection === 'forbidden' || lesson.status !== 'planned')
    ) {
      void recorder.current?.stop(true);
    }
  }, [local, state.active, state.connection, lesson.status]);
  useEffect(() => {
    if (local && state.connection !== 'connected') recorder.current?.markIncomplete();
  }, [local, state.connection]);
  useEffect(() => {
    const leave = () => recorder.current?.dispose();

    window.addEventListener('pagehide', leave);

    return () => window.removeEventListener('pagehide', leave);
  }, []);

  async function action(operation: () => Promise<unknown>) {
    setBusy(true);
    setError(false);

    try {
      await operation();
      await query.refetch();
    } catch {
      setError(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function start() {
    setBusy(true);
    setError(false);

    let capture: LessonRecorder | undefined;

    try {
      capture = new LessonRecorder(
        lesson.id,
        () => {
          const snapshot = client?.getSnapshot();

          return snapshot
            ? [
                ...(snapshot.local ? [snapshot.local] : []),
                ...snapshot.peers.map((peer) => peer.stream),
              ]
            : [];
        },
        () => {
          if (alive.current) setError(true);
        },
        () => {
          if (alive.current) {
            setLocal(false);
            setBusy(false);
            void query.refetch();
          }
        }
      );
      recorder.current = capture;
      await capture.prepare();

      const recording = await resources.startRecording(
        lesson.id,
        (i18n.resolvedLanguage || 'ru') as Locale,
        speechLanguage
      );

      if (!alive.current) {
        capture.dispose();

        return;
      }

      capture.start(recording.sessionId);
      setLocal(true);
      await query.refetch();
    } catch {
      capture?.dispose();
      recorder.current = null;

      if (alive.current) setError(true);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <Card className="space-y-4" aria-label={t('ai.title')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t('ai.title')}</h2>
        <p
          role="status"
          className={
            record?.status === 'recording'
              ? 'font-semibold text-destructive'
              : 'text-muted-foreground'
          }
        >
          {record ? t(`ai.status.${record.status}`) : t('ai.status.off')}
        </p>
      </div>
      <p className="text-sm text-muted-foreground">{t('ai.description')}</p>
      {query.isError && <p role="alert">{t('ai.actionFailed')}</p>}
      {query.data && !query.data.configured && <p>{t('ai.notConfigured')}</p>}
      {record?.incomplete && (
        <p role="alert" className="font-semibold">
          {t('ai.incomplete')}
        </p>
      )}
      {record?.status === 'recording' && <p>{t(local ? 'ai.keepOpen' : 'ai.recordingNotice')}</p>}
      {error && <p role="alert">{t('ai.actionFailed')}</p>}
      {record?.status === 'failed' && (
        <p role="alert">{t(errorLabels[record.error || ''] || 'ai.providerFailed')}</p>
      )}
      {record?.status === 'needs_review' && (
        <p role="alert" className="font-semibold">
          {t(record.error === 'AI_SUMMARY_EMPTY' ? 'ai.emptySummary' : 'ai.transcriptReview')}
        </p>
      )}
      {record?.qualityWarnings?.includes('belarusian_review') && <p>{t('ai.belarusianReview')}</p>}
      {record?.progress &&
        ['processing', 'failed', 'ready', 'empty', 'needs_review'].includes(record.status) && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('ai.progress', {
              done: record.progress.transcribed,
              total: record.progress.total,
            })}
            {record.status === 'processing' &&
              record.stage === 'summary' &&
              ` · ${t('ai.summarizing')}`}
          </p>
        )}
      {!!record?.segments.length &&
        record.progress &&
        record.progress.transcribed < record.progress.total && <p>{t('ai.partialTranscript')}</p>}
      {tutor && (
        <div className="flex flex-wrap gap-3">
          {(!record || ['failed', 'needs_review'].includes(record.status)) && (
            <Select
              aria-label={t('ai.speechLanguage')}
              value={speechLanguage}
              disabled={busy}
              onValueChange={(value) => setSpeechLanguage(value as Locale | 'auto')}
              options={[
                { value: 'auto', label: t('ai.detectSpeech') },
                { value: 'ru', label: 'Русский' },
                { value: 'en', label: 'English' },
                { value: 'be', label: 'Беларуская' },
              ]}
            />
          )}
          {!record && (
            <Button
              disabled={busy || !state.active || !query.data?.configured || query.isError}
              onClick={() => void start()}
            >
              {t('ai.start')}
            </Button>
          )}
          {!record && !state.active && <p className="self-center text-sm">{t('ai.joinFirst')}</p>}
          {local && (
            <Button disabled={busy} onClick={() => void action(() => recorder.current!.stop())}>
              {t('ai.finish')}
            </Button>
          )}
          {record?.status === 'interrupted' && (
            <Button
              disabled={busy}
              onClick={() =>
                void action(() =>
                  resources.finishRecording(lesson.id, record.sessionId, record.chunks.length, true)
                )
              }
            >
              {t('ai.processSaved')}
            </Button>
          )}
          {record && ['failed', 'needs_review'].includes(record.status) && (
            <Button
              disabled={busy}
              onClick={() =>
                void action(() =>
                  resources.retryRecording(lesson.id, record.sessionId, speechLanguage)
                )
              }
            >
              {t('ai.retry')}
            </Button>
          )}
          {record && !local && (
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t('ai.deleteConfirm')))
                  void action(() => resources.deleteRecording(lesson.id));
              }}
            >
              {t('ai.delete')}
            </Button>
          )}
        </div>
      )}
      {record?.summary && (
        <div className="grid gap-5 md:grid-cols-2">
          {categories.map((category) => (
            <div key={category}>
              <h3 className="font-semibold">{t(`ai.${category}`)}</h3>
              {record.summary![category].length ? (
                <ul className="mt-2 space-y-2">
                  {record.summary![category].map((item, index) => (
                    <li key={index} className="break-words">
                      <span>{item.text}</span>{' '}
                      <a
                        onClick={() => {
                          const details = document
                            .getElementById(`transcript-${item.segmentIds[0]}`)
                            ?.closest('details');

                          if (details) details.open = true;
                        }}
                        className="underline text-muted-foreground"
                        href={`#transcript-${item.segmentIds[0]}`}
                      >
                        {time(record.segments[item.segmentIds[0]]?.start || 0)}
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{t('ai.notMentioned')}</p>
              )}
            </div>
          ))}
        </div>
      )}
      {!!record?.segments.length && (
        <details>
          <summary className="cursor-pointer font-semibold">{t('ai.transcript')}</summary>
          <p className="my-3 text-sm text-muted-foreground">{t('ai.speakersUnknown')}</p>
          <ol className="max-h-96 space-y-3 overflow-y-auto">
            {record.segments.map((segment, index) => (
              <li id={`transcript-${index}`} key={index} className="break-words">
                <span className="font-mono text-sm text-muted-foreground">
                  {time(segment.start)}–{time(segment.end)}
                </span>{' '}
                {segment.uncertain && <span className="text-sm">[{t('ai.uncertain')}] </span>}
                {segment.text}
              </li>
            ))}
          </ol>
        </details>
      )}
      {!!record?.chunks.length && (
        <details>
          <summary className="cursor-pointer font-semibold">{t('ai.audio')}</summary>
          {record.audioExpired ? (
            <p className="mt-3">{t('ai.expired')}</p>
          ) : (
            <div className="mt-3 space-y-3">
              {record.chunks.map((chunk) => (
                <AudioPart
                  key={`${record.sessionId}-${chunk.index}`}
                  lessonId={lesson.id}
                  index={chunk.index}
                  label={`${time(chunk.offset)}–${time(chunk.offset + chunk.duration)}`}
                />
              ))}
            </div>
          )}
        </details>
      )}
    </Card>
  );
}
