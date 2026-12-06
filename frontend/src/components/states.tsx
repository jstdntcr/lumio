import { useTranslation } from 'react-i18next';
import { useEffect, type ReactNode } from 'react';
import { BookOpen, CircleAlert } from 'lucide-react';
import { Card } from './ui/card';
import { Button } from './ui/button';
import { Skeleton } from './ui/skeleton';

export function LoadingState({ variant = 'cards' }: { variant?: 'cards' | 'form' | 'table' }) {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={t('Загрузка')}
      className="grid gap-4"
    >
      <span className="sr-only">{t('Загрузка…')}</span>
      <Skeleton className="h-10 w-2/3" />
      {variant === 'table' ? (
        <Card className="space-y-4 overflow-hidden">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="grid grid-cols-3 gap-4">
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
              <Skeleton className="h-5" />
            </div>
          ))}
        </Card>
      ) : variant === 'form' ? (
        <Card className="grid gap-5 sm:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="space-y-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-12" />
            </div>
          ))}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((id) => (
            <Card key={id} className="space-y-5">
              <Skeleton className="h-6 w-2/3" />
              <Skeleton className="h-20 w-full" />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function ErrorState({ retry, message }: { retry?: () => void; message?: string }) {
  const { t } = useTranslation();

  return (
    <Card role="alert" className="grid justify-items-start gap-4">
      <CircleAlert aria-hidden className="size-8 text-destructive" />
      <h2 className="section-title">{t('Не получилось загрузить')}</h2>
      <p className="max-w-xl text-muted-foreground">
        {message ?? t('Не удалось загрузить данные. Проверьте соединение и попробуйте ещё раз.')}
      </p>
      {retry && (
        <Button variant="secondary" onClick={retry}>
          {t('Повторить')}
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="grid justify-items-start gap-3">
      <span className="grid size-16 place-items-center rounded-md bg-secondary">
        <BookOpen aria-hidden className="size-7" />
      </span>
      <h2 className="section-title">{title}</h2>
      <p className="max-w-xl text-muted-foreground">{description}</p>
      {action}
    </Card>
  );
}

export function PageHeader({ title, description }: { title: string; description?: string }) {
  useEffect(() => {
    document.title = `${title} — Lumio`;
  }, [title]);

  return (
    <header className="space-y-3">
      <h1 className="text-3xl leading-tight md:text-4xl">{title}</h1>
      {description && <p className="max-w-2xl text-muted-foreground">{description}</p>}
    </header>
  );
}
