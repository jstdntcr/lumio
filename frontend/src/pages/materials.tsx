import i18n, { intlLocales } from '@/i18n';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { downloadMaterial, resources } from '@/api/resources';
import type { Material } from '@/api/types';
import { useSession } from '@/features/auth/store';
import { errorMessage } from '@/api/client';
import { safeExternalUrl } from '@/lib/utils';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { MaterialEditor } from '@/features/cabinet/material-editor';
import { refreshCabinet } from '@/features/cabinet/queries';

export default function MaterialsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const role = useSession((state) => state.user!.role);
  const [pending, setPending] = useState<number | null>(null);
  const [editor, setEditor] = useState<Material | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Material | null>(null);
  const query = useQuery({
    queryKey: ['private', 'materials'],
    queryFn: ({ signal }) => resources.materials(signal),
  });
  const profile = useQuery({
    queryKey: ['private', 'profile'],
    queryFn: ({ signal }) => resources.profile(signal),
    enabled: role === 'tutor',
  });
  const remove = useMutation({
    mutationFn: (id: number) => resources.deleteMaterial(id),
    onSuccess: () => {
      refreshCabinet();
      setDeleting(null);
    },
  });
  const subject = params.get('subjectId') || '';
  const lesson = params.get('lessonId') || '';
  const subjects = [
    ...new Map(
      (query.data || []).flatMap((item) =>
        item.subject ? [[item.subject.id, item.subject] as const] : []
      )
    ).values(),
  ];
  const lessons = [
    ...new Map(
      (query.data || []).flatMap((item) =>
        item.lessons.map((lesson) => [lesson.id, lesson] as const)
      )
    ).values(),
  ];
  const items =
    query.data?.filter(
      (item) =>
        (!subject || item.subject?.id === Number(subject)) &&
        (!lesson || item.lessons.some((value) => value.id === Number(lesson)))
    ) || [];
  const opened = editor || (params.get('create') === '1' ? 'new' : null);

  function change(key: string, value: string) {
    setParams((current) => {
      const next = new URLSearchParams(current);

      if (value) next.set(key, value);
      else next.delete(key);

      return next;
    });
  }

  function close() {
    setEditor(null);

    if (params.has('create')) change('create', '');
  }

  async function download(material: Material) {
    setPending(material.id);

    try {
      await downloadMaterial(material);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title={t('Материалы')} description={t('Файлы и ссылки для ваших занятий.')} />
        {profile.data?.tutor && (
          <Button onClick={() => setEditor('new')}>{t('cab.addMaterial')}</Button>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Select
          aria-label={t('booking.subject')}
          value={subject}
          onValueChange={(value) => change('subjectId', value)}
          options={[
            { value: '', label: t('cab.allSubjects') },
            ...subjects.map((item) => ({
              value: String(item.id),
              label: item.name,
            })),
          ]}
        />
        <Select
          aria-label={t('Занятие')}
          value={lesson}
          onValueChange={(value) => change('lessonId', value)}
          options={[
            { value: '', label: t('cab.allLessons') },
            ...lessons.map((item) => ({
              value: String(item.id),
              label: item.topic,
            })),
          ]}
        />
      </div>
      {profile.isError && <ErrorState retry={() => void profile.refetch()} />}
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : items.length ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((material) => {
            const href = safeExternalUrl(material.fileUrl);

            return (
              <Card key={material.id} className="flex min-w-0 flex-col gap-4">
                <FileText aria-hidden />
                <h2 className="section-title break-words">{material.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {[
                    material.subject?.name,
                    material.tutor?.name,
                    material.fileSize !== null
                      ? `${new Intl.NumberFormat(intlLocales[i18n.resolvedLanguage as keyof typeof intlLocales], { maximumFractionDigits: 1 }).format(material.fileSize / 1024)} ${t('КБ')}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {material.description && (
                  <p className="break-words text-muted-foreground">{material.description}</p>
                )}
                <p className="break-words text-sm text-muted-foreground">
                  {material.lessons.map((item) => item.topic).join(' · ')}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {material.type === 'file' ? (
                    <Button
                      variant="secondary"
                      onClick={() => void download(material)}
                      disabled={pending !== null}
                    >
                      <Download />
                      {pending === material.id ? t('Скачиваем…') : t('Скачать')}
                    </Button>
                  ) : href ? (
                    <Button variant="secondary" asChild>
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        <ExternalLink />
                        {t('Открыть ссылку')}
                      </a>
                    </Button>
                  ) : (
                    <p role="alert" className="text-sm text-destructive">
                      {t('Ссылка недоступна.')}
                    </p>
                  )}
                  {profile.data?.tutor && (
                    <>
                      <Button variant="secondary" onClick={() => setEditor(material)}>
                        {t('cab.attachMaterial')}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={() => {
                          remove.reset();
                          setDeleting(material);
                        }}
                      >
                        {t('Удалить')}
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title={t('Материалов пока нет')}
          description={t('Здесь появятся файлы и ссылки, доступные вам на платформе.')}
        />
      )}
      {opened && profile.data?.tutor && (
        <MaterialEditor
          tutor={profile.data.tutor}
          material={opened === 'new' ? undefined : opened}
          onClose={close}
        />
      )}
      <Dialog
        open={!!deleting}
        onOpenChange={(value) => {
          if (!value && !remove.isPending) setDeleting(null);
        }}
      >
        <DialogContent closeDisabled={remove.isPending}>
          <DialogTitle className="section-title pr-8">{t('cab.deleteMaterial')}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {t('cab.deleteMaterialHint', { title: deleting?.title })}
          </DialogDescription>
          {remove.isError && (
            <p role="alert" className="text-destructive">
              {errorMessage(remove.error)}
            </p>
          )}
          <Button
            disabled={remove.isPending}
            onClick={() => {
              if (deleting && !remove.isPending) remove.mutate(deleting.id);
            }}
          >
            {t('Удалить')}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
