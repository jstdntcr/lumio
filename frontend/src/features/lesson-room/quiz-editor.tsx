import { useId, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { errorMessage } from '@/api/client';
import { lessonWorkspace, type QuizQuestion, type QuizQuestionType } from '@/api/lesson-workspace';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

import { toggleChoice } from './quiz-choices';

type Draft = {
  id: number;
  type: QuizQuestionType;
  prompt: string;
  options: string[];
  correct: number[];
};
let nextId = 0;
const question = (): Draft => ({
  id: nextId++,
  type: 'single',
  prompt: '',
  options: ['', ''],
  correct: [],
});

function questionForPublish({ type, prompt, options, correct }: Draft): QuizQuestion {
  if (type === 'text') return { type, prompt };
  if (type === 'single') return { type, prompt, options, correct: correct[0] };

  return { type, prompt, options, correct };
}
const distinct = (options: string[]) =>
  new Set(options.map((option) => option.trim().toLowerCase())).size === options.length;

export function QuizEditor({
  lessonId,
  onPublish,
  onClose,
}: {
  lessonId: number;
  onPublish: (id: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [title, setTitle] = useState('');
  const [draft, setDraft] = useState(() => [question()]);
  const publish = useMutation({
    mutationFn: () => lessonWorkspace.publishQuiz(lessonId, title, draft.map(questionForPublish)),
    onSuccess: ({ id }) => {
      toast.success(t('quiz.published'));
      onPublish(id);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
  const update = (qid: number, patch: Partial<Draft>) => {
    setDraft((items) => items.map((item) => (item.id === qid ? { ...item, ...patch } : item)));
  };
  const complete =
    title.trim() &&
    draft.every(
      (item) =>
        item.prompt.trim() &&
        (item.type === 'text' ||
          (item.correct.length > 0 &&
            item.options.every((option) => option.trim()) &&
            distinct(item.options)))
    );

  return (
    <form
      className="space-y-4 rounded-lg border border-border p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (complete) publish.mutate();
      }}
    >
      <div className="grid gap-1">
        <label className="font-semibold" htmlFor={id}>
          {t('quiz.name')}
        </label>
        <Input
          id={id}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={150}
        />
      </div>
      <p className="text-sm text-muted-foreground">{t('quiz.editorHint')}</p>
      {draft.map((item, index) => {
        const promptId = `${id}-${item.id}`;
        return (
          <fieldset className="min-w-0 space-y-3 rounded-md border border-border p-3" key={item.id}>
            <legend className="px-1 font-semibold">
              {t('quiz.question', { number: index + 1 })}
            </legend>
            <div className="grid gap-1">
              <label htmlFor={promptId} className="text-sm font-medium">
                {t('quiz.prompt')}
              </label>
              <Textarea
                id={promptId}
                rows={2}
                maxLength={500}
                value={item.prompt}
                onChange={(event) => update(item.id, { prompt: event.target.value })}
              />
            </div>
            <label className="grid gap-1 text-sm font-medium">
              {t('quiz.questionType')}
              <select
                className="min-h-11 w-full rounded-md border border-control bg-background px-3"
                value={item.type}
                onChange={(event) => {
                  const type = event.target.value as QuizQuestionType;
                  update(item.id, {
                    type,
                    correct: type === 'single' ? item.correct.slice(0, 1) : item.correct,
                  });
                }}
              >
                <option value="single">{t('quiz.singleType')}</option>
                <option value="multiple">{t('quiz.multipleType')}</option>
                <option value="text">{t('quiz.textType')}</option>
              </select>
            </label>
            {item.type === 'text' ? (
              <p className="text-sm text-muted-foreground">{t('quiz.manualHint')}</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {t(item.type === 'multiple' ? 'quiz.markMultiple' : 'quiz.markSingle')}
                </p>
                <div className="grid gap-2">
                  {item.options.map((option, choice) => (
                    <div className="flex items-center gap-2" key={choice}>
                      <label
                        className="grid size-11 shrink-0 place-items-center rounded-md hover:bg-muted"
                        title={t('quiz.markCorrect', { number: choice + 1 })}
                      >
                        <input
                          type={item.type === 'multiple' ? 'checkbox' : 'radio'}
                          name={promptId}
                          className="size-4 accent-primary"
                          aria-label={t('quiz.markCorrect', { number: choice + 1 })}
                          checked={item.correct.includes(choice)}
                          onChange={() =>
                            update(item.id, {
                              correct:
                                item.type === 'multiple'
                                  ? toggleChoice(item.correct, choice)
                                  : [choice],
                            })
                          }
                        />
                      </label>
                      <Input
                        aria-label={t('quiz.option', { number: choice + 1 })}
                        placeholder={t('quiz.option', { number: choice + 1 })}
                        maxLength={250}
                        value={option}
                        onChange={(event) =>
                          update(item.id, {
                            options: item.options.map((value, i) =>
                              i === choice ? event.target.value : value
                            ),
                          })
                        }
                      />
                      {item.options.length > 2 && (
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={t('quiz.removeOption', { number: choice + 1 })}
                          onClick={() =>
                            update(item.id, {
                              options: item.options.filter((_option, i) => i !== choice),
                              correct: item.correct
                                .filter((value) => value !== choice)
                                .map((value) => value - Number(value > choice)),
                            })
                          }
                        >
                          <X aria-hidden />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {item.options.every((option) => option.trim()) && !distinct(item.options) && (
                  <p className="text-sm text-destructive">{t('quiz.distinct')}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {item.options.length < 6 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => update(item.id, { options: [...item.options, ''] })}
                    >
                      <Plus aria-hidden />
                      {t('quiz.addOption')}
                    </Button>
                  )}
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {draft.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDraft((items) => items.filter((entry) => entry.id !== item.id))}
                >
                  {t('quiz.removeQuestion')}
                </Button>
              )}
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        {draft.length < 20 && (
          <Button
            size="sm"
            variant="secondary"
            disabled={publish.isPending}
            onClick={() => setDraft((items) => [...items, question()])}
          >
            <Plus aria-hidden />
            {t('quiz.addQuestion')}
          </Button>
        )}
        <Button size="sm" type="submit" disabled={!complete || publish.isPending}>
          {t('quiz.publish')}
        </Button>
        <Button size="sm" variant="ghost" disabled={publish.isPending} onClick={onClose}>
          {t('Отмена')}
        </Button>
      </div>
    </form>
  );
}
