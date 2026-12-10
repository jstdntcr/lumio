import { useId, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronLeft, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage } from '@/api/client';
import {
  lessonWorkspace,
  workspaceKey,
  type Quiz,
  type QuizAttempt,
  type QuizQuestion,
  type QuizAnswer,
  type QuizTextMarks,
} from '@/api/lesson-workspace';
import type { Lesson, User } from '@/api/types';
import { ErrorState, LoadingState } from '@/components/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { dateTime } from '@/lib/utils';
import { QuizEditor } from './quiz-editor';

import { toggleChoice } from './quiz-choices';

function choiceText(options: string[], answer: number | number[]) {
  return Array.isArray(answer)
    ? answer.map((index) => options[index]).join(' · ')
    : options[answer];
}

function answeredCorrectly(question: Exclude<QuizQuestion, { type: 'text' }>, answer: QuizAnswer) {
  if (question.type === 'single') return answer === question.correct;

  const key = question.correct;
  return (
    Array.isArray(answer) &&
    key?.length === answer.length &&
    key.every((choice) => answer.includes(choice))
  );
}

function Score({
  score,
  total,
  pending,
  personal = false,
}: {
  score: number;
  total: number;
  pending: number;
  personal?: boolean;
}) {
  const { t } = useTranslation();
  if (pending === total) return t('quiz.textPending');
  if (pending) return t('quiz.partialScore', { score, total: total - pending });

  return t(personal ? 'quiz.yourScore' : 'quiz.score', { score, total });
}

function Answers({
  quiz,
  attempt,
  marks,
  onMark,
}: {
  quiz: Quiz;
  attempt: QuizAttempt;
  marks?: QuizTextMarks;
  onMark?: (index: number, mark: boolean) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <ol className="grid gap-2">
      {quiz.questions.map((question, index) => {
        const answer = attempt.answers[index];
        const mark = attempt.textMarks?.[index];

        return (
          <li key={index} className="min-w-0 space-y-1 rounded-md bg-muted p-3">
            <p className="whitespace-pre-wrap break-words font-semibold">
              {index + 1}. {question.prompt}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm">
              {t('quiz.chosen', {
                answer:
                  question.type === 'text'
                    ? answer
                    : choiceText(question.options, answer as number | number[]),
              })}
            </p>
            {question.type === 'text' ? (
              onMark ? (
                <fieldset className="mt-2 flex min-w-0 flex-wrap gap-x-4">
                  <legend className="text-sm font-medium">
                    {t('quiz.gradeAnswer', { number: index + 1 })}
                  </legend>
                  {[true, false].map((value) => (
                    <label
                      className="flex min-h-11 cursor-pointer items-center gap-2 text-sm"
                      key={String(value)}
                    >
                      <input
                        type="radio"
                        name={`${id}-${index}`}
                        className="size-4 accent-primary"
                        checked={marks?.[index] === value}
                        onChange={() => onMark(index, value)}
                      />
                      {t(value ? 'quiz.awardPoint' : 'quiz.noPoint')}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <p className="text-sm font-medium">
                  {t(
                    mark === undefined
                      ? 'quiz.awaitReview'
                      : mark
                        ? 'quiz.textAccepted'
                        : 'quiz.textRejected'
                  )}
                </p>
              )
            ) : answeredCorrectly(question, answer) ? (
              <p className="flex items-center gap-2 text-sm font-medium">
                <CheckCircle2 aria-hidden className="size-4" />
                {t('quiz.correct')}
              </p>
            ) : (
              question.correct !== undefined && (
                <p className="whitespace-pre-wrap break-words text-sm font-medium">
                  {t(question.type === 'multiple' ? 'quiz.multipleKey' : 'quiz.answerKey', {
                    answer: choiceText(question.options, question.correct),
                  })}
                </p>
              )
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ReviewNote({ attempt }: { attempt: QuizAttempt }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-1 text-sm">
      <Badge>{t(attempt.reviewedAt ? 'quiz.reviewed' : 'quiz.awaitReview')}</Badge>
      {attempt.feedback && (
        <p className="whitespace-pre-wrap break-words">
          {t('quiz.note', { note: attempt.feedback })}
        </p>
      )}
    </div>
  );
}

function TutorAttempt({
  lessonId,
  quiz,
  attempt,
}: {
  lessonId: number;
  quiz: Quiz;
  attempt: QuizAttempt;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const id = useId();
  const [feedback, setFeedback] = useState('');
  const [marks, setMarks] = useState<QuizTextMarks>({});
  const pending = attempt.reviewedAt
    ? 0
    : quiz.questions.filter((question) => question.type === 'text').length;
  const complete = Object.keys(marks).length === pending;
  const review = useMutation({
    mutationFn: () =>
      lessonWorkspace.reviewQuiz(lessonId, quiz.id, attempt.id, feedback.trim(), marks),
    onSuccess: () => toast.success(t('hw.reviewSaved')),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => client.invalidateQueries({ queryKey: workspaceKey(lessonId, 'quizzes') }),
  });
  return (
    <details className="group rounded-lg border border-border">
      <summary className="cursor-pointer space-x-2 break-words rounded-lg p-4">
        <span className="font-semibold">
          {attempt.student.name || `${t('Ученик')} #${attempt.student.id}`}
        </span>
        <Badge>
          <Score score={attempt.score} total={quiz.questions.length} pending={pending} />
        </Badge>
        <span className="text-sm text-muted-foreground">
          {t(attempt.reviewedAt ? 'quiz.reviewed' : 'quiz.awaitReview')}
        </span>
      </summary>
      <div className="grid gap-3 px-4 pb-4">
        <p className="text-sm text-muted-foreground">{dateTime(attempt.createdAt)}</p>
        {attempt.reviewedAt ? (
          <>
            <Answers quiz={quiz} attempt={attempt} />
            <ReviewNote attempt={attempt} />
          </>
        ) : (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (complete) review.mutate();
            }}
          >
            <Answers
              quiz={quiz}
              attempt={attempt}
              marks={marks}
              onMark={(index, mark) => {
                setMarks((current) => ({ ...current, [index]: mark }));
              }}
            />
            {pending > 0 && <p className="text-sm text-muted-foreground">{t('quiz.gradeHint')}</p>}
            <label htmlFor={id} className="font-medium">
              {t('quiz.optionalNote')}
            </label>
            <Textarea
              id={id}
              rows={3}
              maxLength={5000}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
            />
            <Button
              className="justify-self-start"
              size="sm"
              type="submit"
              disabled={!complete || review.isPending}
            >
              {t('quiz.markReviewed')}
            </Button>
          </form>
        )}
      </div>
    </details>
  );
}

function TakeQuiz({ lessonId, quiz }: { lessonId: number; quiz: Quiz }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [answers, setAnswers] = useState<Record<number, QuizAnswer>>({});
  const answered = Object.values(answers).filter((value) =>
    typeof value === 'string' ? !!value.trim() : Array.isArray(value) ? value.length > 0 : true
  ).length;
  const total = quiz.questions.length;
  const submit = useMutation({
    mutationFn: () =>
      lessonWorkspace.submitQuiz(
        lessonId,
        quiz.id,
        quiz.questions.map((_item, index) => answers[index])
      ),
    onSuccess: () => toast.success(t('quiz.submitted')),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () => client.invalidateQueries({ queryKey: workspaceKey(lessonId, 'quizzes') }),
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (answered === total) submit.mutate();
      }}
    >
      <div className="grid gap-1 text-sm">
        <p className="text-muted-foreground">
          {t(
            quiz.questions.some((question) => question.type === 'text')
              ? 'quiz.oneAttemptManual'
              : 'quiz.oneAttempt'
          )}
        </p>
        <label className="grid max-w-sm gap-1">
          <span>{t('quiz.progress', { answered, total })}</span>
          <progress className="h-2 w-full accent-primary" max={total} value={answered} />
        </label>
      </div>
      {quiz.questions.map((question, index) => (
        <fieldset key={index} className="min-w-0 space-y-2 rounded-lg border border-border p-3">
          <legend className="max-w-full whitespace-pre-wrap break-words px-1 font-semibold">
            {index + 1}. {question.prompt}
          </legend>
          {question.type === 'text' ? (
            <label className="grid gap-1 text-sm font-medium">
              {t('quiz.textAnswer')}
              <Textarea
                rows={3}
                maxLength={750}
                value={String(answers[index] ?? '')}
                disabled={submit.isPending}
                onChange={(event) => {
                  const value = event.target.value;
                  setAnswers((current) => ({ ...current, [index]: value }));
                }}
              />
            </label>
          ) : (
            <>
              {question.type === 'multiple' && (
                <p className="text-sm text-muted-foreground">{t('quiz.selectMultiple')}</p>
              )}
              {question.options.map((option, choice) => {
                const answer = answers[index];
                return (
                  <label
                    key={choice}
                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-border px-3 py-2 has-checked:border-primary has-checked:bg-muted"
                  >
                    <input
                      type={question.type === 'multiple' ? 'checkbox' : 'radio'}
                      className="size-4 shrink-0 accent-primary"
                      name={`quiz-${quiz.id}-${index}`}
                      value={choice}
                      checked={Array.isArray(answer) ? answer.includes(choice) : answer === choice}
                      disabled={submit.isPending}
                      onChange={() =>
                        setAnswers((current) => {
                          const previous = current[index];
                          const value =
                            question.type === 'multiple'
                              ? toggleChoice(Array.isArray(previous) ? previous : [], choice)
                              : choice;
                          return { ...current, [index]: value };
                        })
                      }
                    />
                    <span className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                      {option}
                    </span>
                  </label>
                );
              })}
            </>
          )}
        </fieldset>
      ))}
      <Button
        className="justify-self-start"
        type="submit"
        disabled={answered < total || submit.isPending}
      >
        {t(submit.isPending ? 'hw.sending' : 'quiz.submit')}
      </Button>
    </form>
  );
}

function QuizDetail({
  lesson,
  quizId,
  tutor,
  back,
}: {
  lesson: Lesson;
  quizId: number;
  tutor: boolean;
  back: () => void;
}) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: [...workspaceKey(lesson.id, 'quizzes'), quizId],
    queryFn: ({ signal }) => lessonWorkspace.quiz(lesson.id, quizId, signal),
    refetchInterval: 30000,
  });

  const backButton = (
    <Button size="sm" variant="ghost" className="justify-self-start" onClick={back}>
      <ChevronLeft aria-hidden />
      {t('quiz.back')}
    </Button>
  );
  if (query.isPending)
    return (
      <div className="space-y-4">
        {backButton}
        <LoadingState />
      </div>
    );
  if (query.isError)
    return (
      <div className="space-y-4">
        {backButton}
        <ErrorState retry={() => void query.refetch()} />
      </div>
    );

  const quiz = query.data;
  const [attempt] = quiz.attempts;
  const pending = attempt?.reviewedAt
    ? 0
    : quiz.questions.filter((question) => question.type === 'text').length;

  return (
    <div className="grid gap-4">
      {backButton}
      <h3 className="break-words font-sans text-lg font-semibold">{quiz.title}</h3>
      {tutor ? (
        <>
          <details className="rounded-lg border border-border p-4">
            <summary className="cursor-pointer font-semibold">{t('quiz.key')}</summary>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              {quiz.questions.map((question, index) => (
                <li key={index} className="break-words">
                  <p>{question.prompt}</p>
                  <p className="text-sm text-muted-foreground">
                    {question.type === 'text'
                      ? t('quiz.manualHint')
                      : question.correct !== undefined &&
                        t(question.type === 'multiple' ? 'quiz.multipleKey' : 'quiz.answerKey', {
                          answer: choiceText(question.options, question.correct),
                        })}
                  </p>
                </li>
              ))}
            </ol>
          </details>
          <h4 className="font-semibold">{t('quiz.results')}</h4>
          {quiz.attempts.length ? (
            quiz.attempts.map((item) => (
              <TutorAttempt key={item.id} lessonId={lesson.id} quiz={quiz} attempt={item} />
            ))
          ) : (
            <p className="text-sm text-muted-foreground">{t('quiz.noAttempts')}</p>
          )}
        </>
      ) : attempt ? (
        <>
          <div className="rounded-lg border border-border p-4" role="status">
            <p className="mb-2 text-lg font-semibold">
              <Score
                personal
                score={attempt.score}
                total={quiz.questions.length}
                pending={pending}
              />
            </p>
            <ReviewNote attempt={attempt} />
          </div>
          <Answers quiz={quiz} attempt={attempt} />
        </>
      ) : lesson.status === 'cancelled' ? (
        <p className="text-sm text-muted-foreground">{t('quiz.cancelled')}</p>
      ) : (
        <TakeQuiz lessonId={lesson.id} quiz={quiz} />
      )}
    </div>
  );
}

export function QuizPanel({ lesson, user }: { lesson: Lesson; user: User }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [mode, setMode] = useState<number | 'editor' | 'list'>('list');
  const tutor = user.role === 'tutor';
  const queryKey = workspaceKey(lesson.id, 'quizzes');
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => lessonWorkspace.quizzes(lesson.id, signal),
    refetchInterval: 30000,
  });

  return (
    <Card id="lesson-quizzes" className="space-y-4 scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t('quiz.title')}</h2>
        {tutor && lesson.status !== 'cancelled' && mode === 'list' && (
          <Button size="sm" variant="secondary" onClick={() => setMode('editor')}>
            <Plus aria-hidden />
            {t('quiz.create')}
          </Button>
        )}
      </div>
      {mode === 'editor' ? (
        <QuizEditor
          lessonId={lesson.id}
          onClose={() => setMode('list')}
          onPublish={(id) => {
            void client.invalidateQueries({ queryKey });
            setMode(id);
          }}
        />
      ) : typeof mode === 'number' ? (
        <QuizDetail
          key={mode}
          lesson={lesson}
          quizId={mode}
          tutor={tutor}
          back={() => setMode('list')}
        />
      ) : query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : query.data.length ? (
        <ul className="grid gap-3">
          {query.data.map((quiz) => (
            <li
              key={quiz.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4"
            >
              <div className="min-w-0">
                <h3 className="break-words font-sans font-semibold">{quiz.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {'attemptCount' in quiz ? (
                    t('quiz.summary', {
                      attempts: quiz.attemptCount,
                      pending: quiz.unreviewedCount,
                    })
                  ) : quiz.score !== null ? (
                    <Score
                      score={quiz.score}
                      total={quiz.questionCount}
                      pending={quiz.reviewed ? 0 : quiz.textCount}
                    />
                  ) : (
                    t('quiz.questionCount', { total: quiz.questionCount })
                  )}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                aria-label={`${t('attemptCount' in quiz || quiz.score !== null ? 'quiz.openResults' : 'quiz.take')} · ${quiz.title}`}
                onClick={() => setMode(quiz.id)}
              >
                {t(
                  'attemptCount' in quiz || quiz.score !== null ? 'quiz.openResults' : 'quiz.take'
                )}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t('quiz.empty')}</p>
      )}
    </Card>
  );
}
