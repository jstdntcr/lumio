import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import axios from 'axios';
import type { Material, OwnTutor, Lesson } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { FormDialog } from '@/components/form-dialog';
import { ErrorState, LoadingState } from '@/components/states';
import { dateTime } from '@/lib/utils';
import { refreshCabinet } from './queries';

export function MaterialEditor({
  tutor,
  material,
  initialLesson,
  onClose,
}: {
  tutor: OwnTutor;
  material?: Material;
  initialLesson?: Lesson;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const lock = useRef(false);
  const [type, setType] = useState('file');
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [url, setUrl] = useState('');
  const [subject, setSubject] = useState('');
  const [ids, setIds] = useState(
    material?.lessons.map((lesson) => lesson.id) || (initialLesson ? [initialLesson.id] : [])
  );
  const [validation, setValidation] = useState('');
  const lessons = useQuery({
    queryKey: ['private', 'lessons', 'material-options', tutor.id],
    queryFn: ({ signal }) =>
      resources.lessons(0, signal, {
        tutorId: tutor.id,
        order: 'DESC',
        limit: 100,
      }),
  });
  const choices = [...(lessons.data?.items || [])];

  if (initialLesson && !choices.some((lesson) => lesson.id === initialLesson.id))
    choices.unshift(initialLesson);

  const mutation = useMutation({
    mutationFn: async () => {
      if (material) return resources.updateMaterial(material.id, { lessonIds: ids });

      if (type === 'file') {
        const body = new FormData();

        body.append('file', file!);
        body.append('title', title.trim());

        if (description.trim()) body.append('description', description.trim());

        if (subject) body.append('subjectId', subject);

        body.append('lessonIds', JSON.stringify(ids));

        return resources.uploadMaterial(body);
      }

      return resources.createMaterial({
        tutorId: tutor.id,
        title: title.trim(),
        description: description.trim(),
        fileUrl: url.trim(),
        type: type as 'link' | 'video',
        subjectId: subject ? Number(subject) : null,
        lessonIds: ids,
      });
    },
    onSuccess: () => {
      refreshCabinet();
      onClose();
    },
  });

  async function submit(event: FormEvent) {
    event.preventDefault();

    if (lock.current) return;

    if (
      !material &&
      type === 'file' &&
      (!file || file.size > 50 * 1024 * 1024 || !/\.(pdf|docx|pptx|zip)$/i.test(file.name))
    ) {
      setValidation('cab.allowedFiles');

      return;
    }

    setValidation('');
    lock.current = true;

    try {
      await mutation.mutateAsync();
    } catch {
      /* Keep the selected file and all form fields. */
    } finally {
      lock.current = false;
    }
  }

  return (
    <FormDialog
      pending={mutation.isPending}
      onClose={onClose}
      title={t(material ? 'cab.attachMaterial' : 'cab.addMaterial')}
      description={material ? material.title : t('cab.materialHint')}
    >
      <Form onSubmit={submit} aria-busy={mutation.isPending}>
        <fieldset disabled={mutation.isPending} className="space-y-4">
          {!material && (
            <>
              <Select
                aria-label={t('cab.materialType')}
                value={type}
                onValueChange={setType}
                options={[
                  { value: 'file', label: t('cab.file') },
                  { value: 'link', label: t('cab.link') },
                  { value: 'video', label: t('cab.videoLink') },
                ]}
              />
              <div className="field">
                <label className="label" htmlFor="material-title">
                  {t('cab.materialTitle')}
                </label>
                <Input
                  id="material-title"
                  required
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              {type === 'file' ? (
                <div className="field">
                  <label className="label" htmlFor="material-file">
                    {t('cab.file')}
                  </label>
                  <Input
                    id="material-file"
                    type="file"
                    required
                    accept=".pdf,.docx,.pptx,.zip"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  <p className="text-sm text-muted-foreground">{t('cab.allowedFiles')}</p>
                </div>
              ) : (
                <div className="field">
                  <label className="label" htmlFor="material-url">
                    {t('cab.link')}
                  </label>
                  <Input
                    id="material-url"
                    type="url"
                    required
                    maxLength={255}
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                </div>
              )}
              <div className="field">
                <label className="label" htmlFor="material-subject">
                  {t('booking.subject')}
                </label>
                <Select
                  id="material-subject"
                  value={subject}
                  onValueChange={setSubject}
                  options={[
                    { value: '', label: t('cab.withoutSubject') },
                    ...tutor.subjects.map((item) => ({
                      value: String(item.id),
                      label: item.name,
                    })),
                  ]}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="material-description">
                  {t('cab.description')}
                </label>
                <Textarea
                  id="material-description"
                  maxLength={5000}
                  rows={3}
                  className="w-full rounded-xl border bg-background p-3"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </>
          )}
          <div className="space-y-2">
            <p className="font-semibold">{t('cab.attachToLessons')}</p>
            {lessons.isPending ? (
              <LoadingState />
            ) : lessons.isError ? (
              <ErrorState retry={() => void lessons.refetch()} />
            ) : (
              <div className="max-h-48 space-y-2 overflow-y-auto">
                {choices.map((lesson) => (
                  <label
                    key={lesson.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3"
                  >
                    <Checkbox
                      checked={ids.includes(lesson.id)}
                      onChange={(e) =>
                        setIds((current) =>
                          e.target.checked
                            ? [...current, lesson.id]
                            : current.filter((id) => id !== lesson.id)
                        )
                      }
                    />
                    <span className="min-w-0 break-words">
                      {lesson.topic}
                      <span className="block text-sm text-muted-foreground">
                        {dateTime(lesson.scheduledAt)}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
            {lessons.data && lessons.data.total > choices.length && (
              <p className="text-sm text-muted-foreground">
                {t('cab.firstLessons', { count: choices.length })}
              </p>
            )}
            <p className="text-sm text-muted-foreground">{t('cab.materialAccess')}</p>
          </div>
          {validation && (
            <p role="alert" className="text-destructive">
              {t(validation)}
            </p>
          )}
          {mutation.isError && (
            <p role="alert" className="text-destructive">
              {axios.isAxiosError(mutation.error) && mutation.error.response?.status === 413
                ? t('cab.allowedFiles')
                : errorMessage(mutation.error)}
            </p>
          )}
          <Button type="submit" disabled={mutation.isPending || lessons.isError} className="w-full">
            {t(mutation.isPending ? 'cab.saving' : 'cab.save')}
          </Button>
        </fieldset>
      </Form>
    </FormDialog>
  );
}
