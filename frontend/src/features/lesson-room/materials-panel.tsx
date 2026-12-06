import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, ExternalLink, FileText } from 'lucide-react';
import { toast } from 'sonner';
import type { Lesson, Material, User } from '@/api/types';
import { resources, downloadMaterial } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { safeExternalUrl } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/states';
import { MaterialEditor } from '@/features/cabinet/material-editor';

export function LessonMaterials({ lesson, user }: { lesson: Lesson; user: User }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ['private', 'materials', 'lesson', lesson.id],
    queryFn: ({ signal }) => resources.materials(signal, { lessonId: lesson.id }),
    refetchInterval: 30000,
  });
  const profile = useQuery({
    queryKey: ['private', 'profile'],
    queryFn: ({ signal }) => resources.profile(signal),
    enabled: user.role === 'tutor',
  });
  const own = profile.data?.tutor;
  const tutor = own && own.id === lesson.tutor?.id ? own : null;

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
    <section aria-label={t('room.materials')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t('room.materials')}</h2>
        {tutor && (
          <Button variant="secondary" onClick={() => setOpen(true)}>
            {t('cab.addMaterial')}
          </Button>
        )}
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : query.data.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {query.data.map((material) => {
            const href = safeExternalUrl(material.fileUrl);

            return (
              <Card key={material.id} className="flex min-w-0 flex-col gap-3 border border-border">
                <FileText aria-hidden className="size-5" />
                <h3 className="break-words font-sans text-base font-semibold">{material.title}</h3>
                {material.description && (
                  <p className="break-words text-sm text-muted-foreground">
                    {material.description}
                  </p>
                )}
                {material.type === 'file' ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-auto self-start"
                    disabled={pending !== null}
                    onClick={() => void download(material)}
                  >
                    <Download />
                    {t(pending === material.id ? 'Скачиваем…' : 'Скачать')}
                  </Button>
                ) : href ? (
                  <Button variant="secondary" size="sm" className="mt-auto self-start" asChild>
                    <a href={href} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      {t('Открыть ссылку')}
                    </a>
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('Ссылка недоступна.')}</p>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('room.noMaterials')}</p>
      )}
      {profile.isError && <ErrorState retry={() => void profile.refetch()} />}
      {open && tutor && (
        <MaterialEditor tutor={tutor} initialLesson={lesson} onClose={() => setOpen(false)} />
      )}
    </section>
  );
}
