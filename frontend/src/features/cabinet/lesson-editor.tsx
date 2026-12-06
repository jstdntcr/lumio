import { Textarea } from '@/components/ui/textarea';
import { DateTimeInput } from '@/components/ui/date-time-input';
import { Form } from '@/components/ui/form';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Lesson, OwnTutor, StudentProfile } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { FormDialog } from '@/components/form-dialog';
import { localDateTime } from '@/features/tutors/booking-dialog';
import { refreshCabinet } from './queries';

export function LessonEditor({
  tutor,
  students,
  lesson,
  onClose,
}: {
  tutor: OwnTutor;
  students: StudentProfile[];
  lesson?: Lesson;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lock = useRef(false);
  const [topic, setTopic] = useState(lesson?.topic || '');
  const [when, setWhen] = useState(lesson ? localDateTime(new Date(lesson.scheduledAt)) : '');
  const [duration, setDuration] = useState(String(lesson?.durationMinutes || 60));
  const [subject, setSubject] = useState(
    String(lesson?.subject?.id || tutor.subjects[0]?.id || '')
  );
  const [ids, setIds] = useState(lesson?.students.map((student) => student.id) || []);
  const [notes, setNotes] = useState(lesson?.notes || '');
  const [validation, setValidation] = useState('');
  const [confirm, setConfirm] = useState<'done' | 'cancelled' | null>(null);
  const choices = [
    ...students,
    ...(lesson?.students.filter((student) => !students.some((item) => item.id === student.id)) ||
      []),
  ];
  const mutation = useMutation({
    mutationFn: async (status?: Lesson['status']) => {
      if (status && lesson) return resources.lessonStatus(lesson.id, status);

      const body = {
        tutorId: tutor.id,
        studentIds: ids,
        subjectId: subject ? Number(subject) : null,
        topic: topic.trim(),
        scheduledAt: new Date(when).toISOString(),
        durationMinutes: Number(duration),
        notes: notes.trim(),
      };

      return lesson ? resources.updateLesson(lesson.id, body) : resources.createLesson(body);
    },
    onSuccess: () => {
      refreshCabinet();
      onClose();
    },
  });

  async function save(event: FormEvent) {
    event.preventDefault();

    if (lock.current) return;

    if (
      !confirm &&
      (!topic.trim() ||
        !ids.length ||
        !Number.isFinite(new Date(when).getTime()) ||
        (!lesson && new Date(when).getTime() <= Date.now()) ||
        !Number.isInteger(+duration) ||
        +duration < 15 ||
        +duration > 1440)
    ) {
      setValidation('cab.lessonInvalid');

      return;
    }

    setValidation('');
    lock.current = true;

    try {
      await mutation.mutateAsync(confirm || undefined);
    } catch {
      /* Keep the draft for retry. */
    } finally {
      lock.current = false;
    }
  }

  return (
    <FormDialog
      pending={mutation.isPending}
      onClose={onClose}
      title={t(
        confirm
          ? confirm === 'done'
            ? 'cab.finishLesson'
            : 'cab.cancelLesson'
          : lesson
            ? 'cab.editLesson'
            : 'cab.createLesson'
      )}
      description={t(confirm ? 'cab.confirmStatus' : 'cab.lessonEditorHint')}
    >
      <Form onSubmit={save} className="space-y-4" aria-busy={mutation.isPending}>
        {confirm ? (
          <p className="font-semibold">{lesson?.topic}</p>
        ) : (
          <>
            <div className="field">
              <label className="label" htmlFor="lesson-topic">
                {t('cab.topic')}
              </label>
              <Input
                id="lesson-topic"
                required
                maxLength={255}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="lesson-subject">
                {t('booking.subject')}
              </label>
              <Select
                id="lesson-subject"
                value={subject}
                onValueChange={setSubject}
                disabled={mutation.isPending}
                options={[
                  { value: '', label: t('cab.withoutSubject') },
                  ...tutor.subjects.map((item) => ({
                    value: String(item.id),
                    label: item.name,
                  })),
                ]}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="field">
                <p className="label">{t('booking.when')}</p>
                <DateTimeInput
                  id="lesson-time"

                  required
                  value={when}
                  onChange={setWhen}
                  disabled={mutation.isPending}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="lesson-duration">
                  {t('cab.duration')}
                </label>
                <Input
                  id="lesson-duration"
                  type="number"
                  min="15"
                  max="1440"
                  required
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  disabled={mutation.isPending}
                />
              </div>
            </div>
            <p className="text-sm text-muted-foreground">{t('booking.localTime')}</p>
            <fieldset>
              <legend className="mb-2 font-semibold">{t('cab.participants')}</legend>
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {choices.map((student) => (
                  <label
                    key={student.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3"
                  >
                    <Checkbox
                      checked={ids.includes(student.id)}
                      disabled={mutation.isPending}
                      onChange={(e) =>
                        setIds((current) =>
                          e.target.checked
                            ? [...current, student.id]
                            : current.filter((id) => id !== student.id)
                        )
                      }
                    />
                    {student.name}
                  </label>
                ))}
              </div>
              {!choices.length && (
                <p className="text-sm text-muted-foreground">{t('cab.noStudents')}</p>
              )}
            </fieldset>
            <div className="field">
              <label className="label" htmlFor="lesson-notes">
                {t('cab.notes')}
              </label>
              <Textarea
                id="lesson-notes"
                rows={3}
                maxLength={5000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={mutation.isPending}
                className="rounded-xl border bg-background p-3"
              />
            </div>
          </>
        )}
        {validation && (
          <p role="alert" className="text-destructive">
            {t(validation)}
          </p>
        )}
        {mutation.isError && (
          <p role="alert" className="text-destructive">
            {errorMessage(mutation.error)}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {confirm ? (
            <Button
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => setConfirm(null)}
            >
              {t('Назад')}
            </Button>
          ) : (
            lesson?.status === 'planned' && (
              <>
                <Button
                  variant="secondary"
                  disabled={mutation.isPending}
                  onClick={() => setConfirm('done')}
                >
                  {t('cab.finishLesson')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={mutation.isPending}
                  onClick={() => setConfirm('cancelled')}
                >
                  {t('cab.cancelLesson')}
                </Button>
              </>
            )
          )}
          <Button type="submit" disabled={mutation.isPending || (!confirm && !choices.length)}>
            {t(mutation.isPending ? 'cab.saving' : confirm ? 'cab.confirm' : 'cab.save')}
          </Button>
        </div>
      </Form>
    </FormDialog>
  );
}
