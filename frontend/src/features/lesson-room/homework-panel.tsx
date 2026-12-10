import { useId, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage } from '@/api/client';
import {
  homeworkUrl,
  lessonWorkspace,
  workspaceKey,
  type Homework,
  type HomeworkReview,
} from '@/api/lesson-workspace';
import { downloadFile } from '@/api/resources';
import type { Lesson, User } from '@/api/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState, LoadingState } from '@/components/states';
import { dateTime } from '@/lib/utils';
import { isAxiosError } from 'axios';

function HomeworkEntry({
  item,
  lessonId,
  tutor,
}: {
  item: Homework;
  lessonId: number;
  tutor: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const feedbackId = useId();
  const [feedback, setFeedback] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const student = item.student.name || `${t('Ученик')} #${item.student.id}`;
  const review = useMutation({
    mutationFn: (status: HomeworkReview) =>
      lessonWorkspace.reviewHomework(lessonId, item.id, status, feedback.trim()),
    onSuccess: () => toast.success(t('hw.reviewSaved')),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => client.invalidateQueries({ queryKey: workspaceKey(lessonId, 'homework') }),
  });
  const download = useMutation({
    mutationFn: () => downloadFile(`${homeworkUrl(lessonId)}/${item.id}/download`, item.fileName),
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <li className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-start gap-2 break-all font-sans font-semibold">
            <FileText aria-hidden className="mt-0.5 size-4 shrink-0" />
            {item.fileName}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {tutor && `${student} · `}
            {dateTime(item.createdAt)}
          </p>
        </div>
        <Badge>{t(item.reviewStatus ? `hw.${item.reviewStatus}` : 'hw.pending')}</Badge>
      </div>
      {item.feedback && (
        <div className="rounded-md bg-muted p-3 text-sm">
          <p className="font-semibold">{t('hw.feedback')}</p>
          <p className="mt-1 whitespace-pre-wrap break-words">{item.feedback}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          <Download aria-hidden />
          {t(download.isPending ? 'Скачиваем…' : 'Скачать')}
        </Button>
        {tutor && !item.reviewStatus && (
          <Button size="sm" aria-expanded={reviewing} onClick={() => setReviewing(!reviewing)}>
            {t(reviewing ? 'hw.closeReview' : 'hw.check')}
          </Button>
        )}
      </div>
      {tutor && !item.reviewStatus && reviewing && (
        <div className="grid gap-2">
          <label htmlFor={feedbackId} className="font-medium">
            {t('hw.feedback')}
          </label>
          <Textarea
            id={feedbackId}
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            maxLength={5000}
            rows={3}
          />
          <p className="text-sm text-muted-foreground">{t('hw.revisionHint')}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={review.isPending} onClick={() => review.mutate('accepted')}>
              {t('hw.accept')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={review.isPending || !feedback.trim()}
              onClick={() => review.mutate('revision')}
            >
              {t('hw.requestRevision')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

export function HomeworkPanel({ lesson, user }: { lesson: Lesson; user: User }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const fileId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const queryKey = workspaceKey(lesson.id, 'homework');
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => lessonWorkspace.homework(lesson.id, signal),
    refetchInterval: 30000,
  });
  const submit = useMutation({
    mutationFn: (file: File) => lessonWorkspace.submitHomework(lesson.id, file),
    onSuccess: () => {
      setFile(null);
      if (input.current) input.current.value = '';
      toast.success(t('hw.submitted'));
    },
    onError: (error) =>
      toast.error(
        isAxiosError(error) && [400, 413].includes(error.response?.status || 0)
          ? t('hw.fileHint')
          : errorMessage(error)
      ),
    onSettled: () => client.invalidateQueries({ queryKey }),
  });

  return (
    <Card id="lesson-homework" className="space-y-4 scroll-mt-24">
      <h2 className="section-title">{t('hw.title')}</h2>
      {user.role === 'student' && lesson.status !== 'cancelled' && (
        <form
          className="grid gap-2 rounded-lg bg-muted p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (file) submit.mutate(file);
          }}
        >
          <label htmlFor={fileId} className="font-semibold">
            {t('hw.chooseFile')}
          </label>
          <div className="flex flex-wrap items-end gap-2 sm:flex-nowrap">
            <Input
              ref={input}
              id={fileId}
              type="file"
              accept=".pdf,.docx,.pptx,.zip,.jpg,.jpeg,.png,.webp"
              aria-describedby={`${fileId}-hint`}
              disabled={submit.isPending}
              onChange={(event) => {
                const selected = event.target.files?.[0] || null;
                if (selected && selected.size > 50 * 1024 * 1024) {
                  toast.error(t('hw.fileHint'));
                  event.target.value = '';
                  setFile(null);
                  return;
                }
                setFile(selected);
              }}
            />
            <Button type="submit" disabled={!file || submit.isPending}>
              {t(submit.isPending ? 'hw.sending' : 'hw.submit')}
            </Button>
          </div>
          <p id={`${fileId}-hint`} className="text-sm text-muted-foreground">
            {t('hw.fileHint')}
          </p>
          {query.data?.[0]?.reviewStatus === 'revision' && (
            <p className="text-sm">{t('hw.resubmitHint')}</p>
          )}
        </form>
      )}
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : query.data.length ? (
        <ul className="grid gap-3">
          {query.data.map((item) => (
            <HomeworkEntry
              key={item.id}
              item={item}
              lessonId={lesson.id}
              tutor={user.role === 'tutor'}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('hw.empty')}</p>
      )}
    </Card>
  );
}
