import { Textarea } from '@/components/ui/textarea';
import { Form } from '@/components/ui/form';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import type { ChatMessage, User } from '@/api/types';
import type { RoomState } from './client';
import { Button } from '@/components/ui/button';
import { ErrorState, LoadingState } from '@/components/states';
import { dateTime } from '@/lib/utils';
import { randomUUID } from '@/lib/uuid';
import { Pencil } from 'lucide-react';

export function ChatPanel({
  lessonId,
  user,
  state,
}: {
  lessonId: number;
  user: User;
  state: RoomState;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [newMessages, setNewMessages] = useState(false);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [draft, setDraft] = useState('');
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState('');
  const [edits, setEdits] = useState<Record<string, ChatMessage>>({});
  const lock = useRef(false);
  const retry = useRef<{ text: string; id: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const lastRead = useRef('');
  const previousRevision = useRef(0);
  const nearBottom = useRef(true);
  const oldHeight = useRef<number | null>(null);
  const previousLast = useRef('');
  const query = useInfiniteQuery({
    queryKey: ['private', 'messages', lessonId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ signal, pageParam }) => resources.messages(lessonId, signal, pageParam),
    getNextPageParam: (page) => page.nextCursor || undefined,
  });

  useEffect(() => {
    if (state.revision && state.revision !== previousRevision.current) {
      previousRevision.current = state.revision;
      void query.refetch();
    }
  }, [state.revision]);

  const messages = useMemo(() => {
    const map = new Map<string, ChatMessage>();

    for (const page of query.data?.pages || [])
      for (const message of page.items) map.set(message._id, message);

    for (const message of [...state.messages, ...Object.values(edits)]) {
      const current = map.get(message._id);
      if (
        !current ||
        Date.parse(message.updatedAt || message.createdAt) >=
          Date.parse(current.updatedAt || current.createdAt)
      )
        map.set(message._id, message);
    }

    for (const id of state.deleted) map.delete(id);

    return [...map.values()].sort((a, b) => a._id.localeCompare(b._id));
  }, [query.data, state.messages, state.deleted, edits]);

  useEffect(() => {
    const node = scroller.current;

    if (!node) return;

    if (oldHeight.current !== null && !query.isFetchingNextPage) {
      node.scrollTop += node.scrollHeight - oldHeight.current;
      oldHeight.current = null;

      return;
    }

    const last = messages.at(-1)?._id || '';

    if (last !== previousLast.current) {
      if (nearBottom.current) {
        node.scrollTop = node.scrollHeight;
        setNewMessages(false);
      } else setNewMessages(true);

      previousLast.current = last;
    }
  }, [messages, query.isFetchingNextPage]);

  const latest = messages.at(-1);

  useEffect(() => {
    if (
      !latest ||
      latest.senderId === user.id ||
      latest.readBy.some((item) => item.userId === user.id) ||
      lastRead.current === latest._id
    )
      return;

    const read = () => {
      if (document.hidden || !nearBottom.current || !scroller.current) return;

      lastRead.current = latest._id;
      void resources.readMessage(lessonId, latest._id).catch(() => {
        if (lastRead.current === latest._id) lastRead.current = '';
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) read();
    });

    if (scroller.current) observer.observe(scroller.current);

    document.addEventListener('visibilitychange', read);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', read);
    };
  }, [latest, lessonId, user.id]);

  async function send(event: FormEvent) {
    event.preventDefault();

    const value = text.trim();

    if (lock.current || !value || value.length > 4000) return;

    if (!retry.current || retry.current.text !== value)
      retry.current = { text: value, id: randomUUID() };

    lock.current = true;
    setPending(true);
    setError(null);

    try {
      await resources.sendMessage(lessonId, value, retry.current.id);
      setText('');
      retry.current = null;
      nearBottom.current = true;
      await query.refetch();
    } catch (error) {
      setError(error);
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  const canWrite = user.role === 'student' || user.role === 'tutor';

  return (
    <section
      aria-label={t('room.chat')}
      className="flex min-w-0 flex-col rounded-xl border border-border bg-card"
    >
      <h2 className="section-title border-b px-4 py-3">{t('room.chat')}</h2>
      <div
        ref={scroller}
        className="room-chat-scroll min-h-64 flex-1 space-y-3 overflow-y-auto px-4 py-3"
        onScroll={(event) => {
          const node = event.currentTarget;

          nearBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 70;

          if (nearBottom.current) setNewMessages(false);
        }}
      >
        {query.hasNextPage && (
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={query.isFetchingNextPage}
            onClick={() => {
              oldHeight.current = scroller.current?.scrollHeight || null;
              void query.fetchNextPage();
            }}
          >
            {t(query.isFetchingNextPage ? 'Загрузка…' : 'room.olderMessages')}
          </Button>
        )}
        {query.isPending ? (
          <LoadingState />
        ) : query.isError ? (
          <ErrorState retry={() => void query.refetch()} />
        ) : (
          !messages.length && (
            <p className="text-sm text-muted-foreground">{t('room.noMessages')}</p>
          )
        )}
        <ol className="space-y-3" aria-label={t('room.messages')}>
          {messages.map((message) => (
            <li
              key={message._id}
              className={`min-w-0 space-y-1 border-l-2 py-1 pl-3 ${message.senderId === user.id ? 'border-primary' : 'border-border'}`}
            >
              <p className="break-words text-sm font-semibold">{message.senderName}</p>
              {editing?._id === message._id ? (
                <Form
                  className="space-y-2 py-2"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (editPending) return;
                    setEditPending(true);
                    setEditError('');
                    try {
                      const result = await resources.editMessage(
                        lessonId,
                        message._id,
                        draft,
                        editing.text
                      );
                      setEdits((values) => ({ ...values, [result._id]: result }));
                      setEditing(null);
                      void query.refetch();
                    } catch (error) {
                      setEditError(errorMessage(error));
                    } finally {
                      setEditPending(false);
                    }
                  }}
                >
                  <label className="sr-only" htmlFor="edit-message">
                    {t('chat.edit')}
                  </label>
                  <Textarea
                    id="edit-message"
                    required
                    maxLength={4000}
                    className="min-h-24 w-full rounded-md border bg-background p-3"
                    value={draft}
                    disabled={editPending}
                    onChange={(event) => setDraft(event.target.value)}
                  />
                  {editError && (
                    <p role="alert" className="text-sm text-destructive">
                      {editError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button type="submit" size="sm" disabled={editPending}>
                      {t('cab.save')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={editPending}
                      onClick={() => setEditing(null)}
                    >
                      {t('chat.cancel')}
                    </Button>
                  </div>
                </Form>
              ) : (
                <p className="break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {message.text}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                <time dateTime={message.createdAt}>{dateTime(message.createdAt)}</time>
                {message.editedAt && ` · ${t('chat.edited')}`}
                {message.senderId === user.id &&
                  message.readBy.some((item) => item.userId !== user.id) &&
                  ` · ${t('room.read')}`}
              </p>
              {canWrite && message.senderId === user.id && editing?._id !== message._id && (
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`${t('chat.edit')}: ${message.text.slice(0, 40)}`}
                  onClick={() => {
                    setEditing(message);
                    setDraft(message.text);
                    setEditError('');
                  }}
                >
                  <Pencil aria-hidden />
                  {t('chat.edit')}
                </Button>
              )}
            </li>
          ))}
        </ol>
      </div>
      {newMessages && (
        <Button
          variant="secondary"
          size="sm"
          className="mx-4 mb-2"
          onClick={() => {
            if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;

            nearBottom.current = true;
            setNewMessages(false);
          }}
        >
          {t('room.newMessages')}
        </Button>
      )}
      {canWrite ? (
        <Form onSubmit={send} className="space-y-3 border-t p-4" aria-busy={pending}>
          <label htmlFor="lesson-message" className="sr-only">
            {t('room.message')}
          </label>
          <Textarea
            id="lesson-message"
            rows={3}
            maxLength={4000}
            value={text}
            disabled={pending}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder={t('room.messageHint')}
            className="w-full resize-y rounded-md border bg-background p-3"
          />
          {error !== null && (
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(error)}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={pending || !text.trim()}>
            {t(pending ? 'room.sending' : 'room.send')}
          </Button>
        </Form>
      ) : (
        <p className="border-t p-4 text-sm text-muted-foreground">{t('room.readOnlyChat')}</p>
      )}
    </section>
  );
}
