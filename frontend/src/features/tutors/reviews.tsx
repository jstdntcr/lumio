import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { Select } from '@/components/ui/select';
import { useState, type FormEvent } from 'react';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Star, ThumbsUp } from 'lucide-react';
import axios from 'axios';
import type { Review, ReviewSort, TutorInteraction } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { useSession } from '@/features/auth/store';
import { queryClient } from '@/lib/query-client';
import { dateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';

function refreshReviews(tutorId: number, stats = true) {
  for (const queryKey of [
    ['public', 'reviews', tutorId],
    ['private', 'own-review', tutorId],
    ...(stats
      ? [
          ['public', 'tutor', tutorId],
          ['public', 'tutors'],
          ['public', 'landing'],
        ]
      : [['public', 'landing', 'reviews', tutorId]]),
  ])
    void queryClient.invalidateQueries({ queryKey });
}

function ReviewEditor({
  tutorId,
  initial,
  onDone,
}: {
  tutorId: number;
  initial?: Review;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const [rating, setRating] = useState(initial?.rating || 5);
  const [comment, setComment] = useState(initial?.comment || '');
  const mutation = useMutation({
    mutationFn: () =>
      initial
        ? resources.updateReview(initial._id, {
            rating,
            comment: comment.trim(),
          })
        : resources.createReview(tutorId, { rating, comment: comment.trim() }),
    onSuccess: () => {
      refreshReviews(tutorId);
      onDone?.();
    },
    onError: (error) => {
      if (axios.isAxiosError(error) && error.response?.status === 409) refreshReviews(tutorId);
    },
  });

  return (
    <Form
      className="space-y-4"
      aria-busy={mutation.isPending}
      onSubmit={(event) => {
        event.preventDefault();

        if (comment.trim() && !mutation.isPending) mutation.mutate();
      }}
    >
      <div className="field">
        <label className="label" htmlFor="review-rating">
          {t('reviews.rating')}
        </label>
        <Select
          id="review-rating"
          value={String(rating)}
          onValueChange={(value) => setRating(Number(value))}
          disabled={mutation.isPending}
          options={[5, 4, 3, 2, 1].map((value) => ({
            value: String(value),
            label: `${value} / 5`,
          }))}
        />
      </div>
      <div className="field">
        <label className="label" htmlFor="review-comment">
          {t('reviews.comment')}
        </label>
        <Textarea
          id="review-comment"
          required
          maxLength={5000}
          rows={4}
          disabled={mutation.isPending}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          className="w-full rounded-xl border bg-background p-4"
        />
      </div>
      {mutation.error && !axios.isCancel(mutation.error) && (
        <p role="alert" className="text-destructive">
          {axios.isAxiosError(mutation.error) && mutation.error.response?.status === 409
            ? t('reviews.duplicate')
            : axios.isAxiosError(mutation.error) && mutation.error.response?.status === 403
              ? t('reviews.eligibility')
              : errorMessage(mutation.error)}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!comment.trim() || mutation.isPending}>
          {t(mutation.isPending ? 'reviews.saving' : initial ? 'reviews.save' : 'reviews.publish')}
        </Button>
        {onDone && (
          <Button variant="secondary" disabled={mutation.isPending} onClick={onDone}>
            {t('reviews.cancel')}
          </Button>
        )}
      </div>
    </Form>
  );
}

function DeleteReview({ review, tutorId }: { review: Review; tutorId: number }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: () => resources.deleteReview(review._id),
    onSuccess: () => {
      setOpen(false);
      refreshReviews(tutorId);
    },
  });

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t('reviews.delete')}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!mutation.isPending) setOpen(value);
        }}
      >
        <DialogContent
          closeDisabled={mutation.isPending}
          onEscapeKeyDown={(e) => {
            if (mutation.isPending) e.preventDefault();
          }}
          onPointerDownOutside={(e) => {
            if (mutation.isPending) e.preventDefault();
          }}
        >
          <DialogTitle className="section-title pr-8">{t('reviews.deleteTitle')}</DialogTitle>
          <DialogDescription>{t('reviews.deleteDescription')}</DialogDescription>
          {mutation.error && (
            <p role="alert" className="text-destructive">
              {errorMessage(mutation.error)}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => setOpen(false)}
            >
              {t('reviews.cancel')}
            </Button>
            <Button
              variant="destructive"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              {t('reviews.delete')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ReviewItem({
  review,
  tutorId,
  ownTutor,
}: {
  review: Review;
  tutorId: number;
  ownTutor: boolean;
}) {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const active = useSession((s) => s.status === 'authenticated' && !s.authAction);
  const [reply, setReply] = useState('');
  const [replying, setReplying] = useState(false);
  const liked = !!user && (review.likes || []).some((like) => like.userId === user.id);
  const mutation = useMutation({
    mutationFn: (action: 'like' | 'reply' | string) =>
      action === 'like'
        ? resources.likeReview(review._id, liked)
        : action === 'reply'
          ? resources.replyReview(review._id, reply.trim())
          : resources.deleteReply(review._id, action),
    onSuccess: (_data, action) => {
      if (action === 'reply') {
        setReply('');
        setReplying(false);
      }

      refreshReviews(tutorId, false);
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();

    if (reply.trim() && !mutation.isPending) mutation.mutate('reply');
  }

  return (
    <Card role="article" aria-label={review.authorName} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={review.authorName} />
          <div>
            <h3 className="break-words font-semibold">{review.authorName}</h3>
            <time dateTime={review.createdAt} className="text-sm text-muted-foreground">
              {dateTime(review.createdAt)}
            </time>
          </div>
        </div>
        <span
          className="flex gap-1"
          aria-label={t('landing.reviews.rating', { rating: review.rating })}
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
      <p className="break-words whitespace-pre-wrap">{review.comment}</p>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={liked}
          aria-label={t('reviews.like')}
          disabled={!active || mutation.isPending}
          onClick={() => mutation.mutate('like')}
        >
          <ThumbsUp aria-hidden />
          {(review.likes || []).length}
        </Button>
        {ownTutor && active && (
          <Button size="sm" variant="secondary" onClick={() => setReplying((value) => !value)}>
            {t('reviews.reply')}
          </Button>
        )}
        {user?.role === 'admin' && <DeleteReview review={review} tutorId={tutorId} />}
      </div>
      {(review.replies || []).map((item) => (
        <div key={item._id} className="space-y-2 rounded-xl bg-background p-4">
          <p className="break-words font-semibold">{item.authorName}</p>
          <p className="break-words whitespace-pre-wrap">{item.text}</p>
          <p className="text-sm text-muted-foreground">{dateTime(item.createdAt)}</p>
          {active && (user?.id === item.authorId || user?.role === 'admin') && (
            <Button
              size="sm"
              variant="secondary"
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(item._id)}
            >
              {t('reviews.deleteReply')}
            </Button>
          )}
        </div>
      ))}
      {replying && (
        <Form onSubmit={submit} className="space-y-3">
          <label className="label block">
            {t('reviews.replyText')}
            <Textarea
              required
              rows={3}
              maxLength={2000}
              disabled={mutation.isPending}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              className="mt-2 w-full rounded-xl border bg-background p-4"
            />
          </label>
          <Button type="submit" disabled={!reply.trim() || mutation.isPending}>
            {t('reviews.sendReply')}
          </Button>
        </Form>
      )}
      {mutation.error && !axios.isCancel(mutation.error) && (
        <p role="alert" className="text-destructive">
          {errorMessage(mutation.error)}
        </p>
      )}
    </Card>
  );
}

export function TutorReviews({
  tutorId,
  interaction,
}: {
  tutorId: number;
  interaction?: TutorInteraction;
}) {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const authenticated = useSession((s) => s.status === 'authenticated');
  const [sort, setSort] = useState<ReviewSort>('newest');
  const [editing, setEditing] = useState(false);
  const query = useInfiniteQuery({
    queryKey: ['public', 'reviews', tutorId, sort],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => resources.reviews(tutorId, 5, signal, pageParam, sort),
    getNextPageParam: (last) => last.nextCursor || undefined,
  });
  const own = useQuery({
    queryKey: ['private', 'own-review', tutorId, user?.id],
    queryFn: ({ signal }) => resources.ownReview(tutorId, signal),
    enabled: authenticated && user?.role === 'student',
  });
  const items = [
    ...new Map(
      query.data?.pages.flatMap((page) => page.items).map((item) => [item._id, item])
    ).values(),
  ];

  return (
    <section aria-label={t('reviews.title')} className="space-y-6">
      {authenticated && user?.role === 'student' ? (
        own.isPending ? (
          <LoadingState />
        ) : own.isError ? (
          <ErrorState retry={() => void own.refetch()} />
        ) : own.data ? (
          <Card className="space-y-4">
            <h2 className="section-title">{t('reviews.yours')}</h2>
            {editing ? (
              <ReviewEditor
                key={own.data._id}
                tutorId={tutorId}
                initial={own.data}
                onDone={() => setEditing(false)}
              />
            ) : (
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  {t('reviews.edit')}
                </Button>
                <DeleteReview review={own.data} tutorId={tutorId} />
              </div>
            )}
          </Card>
        ) : interaction?.canReview ? (
          <Card className="space-y-4">
            <h2 className="section-title">{t('reviews.write')}</h2>
            <ReviewEditor tutorId={tutorId} />
          </Card>
        ) : (
          <p className="rounded-xl bg-secondary p-5">{t('reviews.eligibility')}</p>
        )
      ) : !authenticated ? (
        <p className="rounded-xl bg-secondary p-5">
          {t('reviews.guest')}{' '}
          <Link
            to="/login"
            state={{ from: `/tutors/${tutorId}?tab=reviews` }}
            className="font-semibold underline"
          >
            {t('Войти')}
          </Link>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="section-title">{t('reviews.title')}</h2>
        <div className="field text-sm font-semibold">
          <label htmlFor="review-sort">{t('reviews.sort')}</label>
          <Select
            id="review-sort"
            value={sort}
            onValueChange={(value) => setSort(value as ReviewSort)}
            options={(['newest', 'oldest', 'highest', 'lowest'] as const).map((value) => ({
              value,
              label: t(`reviews.sort.${value}`),
            }))}
          />
        </div>
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : !items.length && query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          {items.length ? (
            <div className="space-y-4">
              {items.map((item) => (
                <ReviewItem
                  key={item._id}
                  review={item}
                  tutorId={tutorId}
                  ownTutor={!!interaction?.isOwnTutor}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title={t('reviews.empty')}
              description={t('landing.reviews.emptyDescription')}
            />
          )}{' '}
          {query.isError && items.length > 0 && <ErrorState retry={() => void query.refetch()} />}{' '}
          {query.hasNextPage && (
            <Button
              variant="secondary"
              disabled={query.isFetchingNextPage}
              onClick={() => void query.fetchNextPage()}
            >
              {t(query.isFetchingNextPage ? 'Загрузка…' : 'reviews.more')}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
