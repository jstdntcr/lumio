import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Quote, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Tutor } from '@/api/types';
import { resources } from '@/api/resources';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/states';

export function LandingReviews({ tutors, unavailable }: { tutors: Tutor[]; unavailable: boolean }) {
  const { t } = useTranslation();
  const sources = tutors.filter((tutor) => tutor.reviewCount > 0).slice(0, 4);
  const queries = useQueries({
    queries: sources.map((tutor) => ({
      queryKey: ['public', 'landing', 'reviews', tutor.id],
      queryFn: ({ signal }: { signal: AbortSignal }) => resources.reviews(tutor.id, 3, signal),
    })),
  });
  const loading = queries.some((query) => query.isPending);
  const failed = queries.filter((query) => query.isError);
  const reviews = queries
    .flatMap((query, index) =>
      (query.data?.items || []).map((review) => ({
        ...review,
        tutor: sources[index],
      }))
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 3);

  return (
    <section
      id="reviews"
      tabIndex={-1}
      aria-labelledby="reviews-title"
      className="scroll-mt-8 space-y-6"
    >
      <div>
        <p className="landing-eyebrow">{t('landing.reviews.eyebrow')}</p>
        <h2 id="reviews-title" className="landing-heading mt-3">
          {t('landing.reviews.title')}
        </h2>
      </div>
      {loading && !reviews.length ? (
        <div role="status" aria-label={t('Загрузка')} className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((id) => (
            <Card key={id} className="space-y-4">
              <Skeleton className="h-6 w-1/2" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-10 w-2/3" />
            </Card>
          ))}
        </div>
      ) : reviews.length ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-4">
          {reviews.map((review) => (
            <Card key={review._id} className="flex flex-col gap-5 bg-accent">
              <div className="flex items-center justify-between gap-3">
                <Quote aria-hidden className="size-7 text-accent-foreground" />
                <span
                  aria-label={t('landing.reviews.rating', {
                    rating: review.rating,
                  })}
                  className="flex gap-1"
                >
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      aria-hidden
                      className={`size-4 text-accent-foreground ${star <= review.rating ? 'fill-current' : ''}`}
                    />
                  ))}
                </span>
              </div>
              <blockquote className="break-words whitespace-pre-wrap">{review.comment}</blockquote>
              <div className="mt-auto flex items-center gap-3 border-t border-border/60 pt-4">
                <Avatar name={review.authorName} />
                <div className="min-w-0">
                  <p className="break-words font-semibold">{review.authorName}</p>
                  <Link
                    className="text-sm text-accent-foreground underline underline-offset-4"
                    to={`/tutors/${review.tutor.id}`}
                  >
                    {t('landing.reviews.about', { name: review.tutor.name })}
                  </Link>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : !failed.length && !unavailable ? (
        <EmptyState
          title={t('landing.reviews.empty')}
          description={t('landing.reviews.emptyDescription')}
        />
      ) : null}
      {(failed.length > 0 || unavailable) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl bg-muted p-5">
          <p className="text-sm text-muted-foreground">{t('landing.reviews.unavailable')}</p>
          {failed.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                for (const query of failed) void query.refetch();
              }}
            >
              {t('Повторить')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
