import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Hand, ImagePlus, Maximize, Minus, Pencil, Plus, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { isAxiosError } from 'axios';
import { errorMessage } from '@/api/client';
import {
  lessonWorkspace,
  workspaceKey,
  type BoardItem,
  type Point,
  type Stroke,
} from '@/api/lesson-workspace';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/states';

import {
  boardPoint,
  fitBoard,
  INITIAL_VIEW,
  MAX_ZOOM,
  MIN_ZOOM,
  viewport,
  zoomAtCenter,
  type BoardView,
} from './board-viewport';

const WIDTH = 1280;
const HEIGHT = 720;
const colors = [
  ['#24272f', 'board.black'],
  ['#215cba', 'board.blue'],
  ['#ad284c', 'board.rose'],
  ['#12704c', 'board.green'],
] as const;
const widths = [
  [3, 'board.thin'],
  [7, 'board.medium'],
  [12, 'board.thick'],
] as const;

function draw(canvas: HTMLCanvasElement | null, strokes: Stroke[], view: BoardView) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  ctx.resetTransform();
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  ctx.setTransform(
    view.zoom,
    0,
    0,
    view.zoom,
    -view.x * WIDTH * view.zoom,
    -view.y * HEIGHT * view.zoom
  );
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const { color, width, points } of strokes) {
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();

    const [x, y] = points[0];
    if (points.length === 1) {
      ctx.arc(x * WIDTH, y * HEIGHT, width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(x * WIDTH, y * HEIGHT);
      for (const [px, py] of points.slice(1)) ctx.lineTo(px * WIDTH, py * HEIGHT);
      ctx.stroke();
    }
  }
}

function position(event: PointerEvent<HTMLCanvasElement>): Point {
  const rect = event.currentTarget.getBoundingClientRect();

  return [(event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height];
}

function BoardPhoto({
  item,
  lessonId,
  view,
}: {
  view: BoardView;
  item: Extract<BoardItem, { kind: 'image' }>;
  lessonId: number;
}) {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void lessonWorkspace.getPhoto(lessonId, item.id, controller.signal).then(
      (blob) => {
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      },
      () => {
        if (!controller.signal.aborted) setFailed(true);
      }
    );

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [lessonId, item.id]);

  const { x, y, width, height } = item.content;
  const style = {
    left: `${(x - view.x) * view.zoom * 100}%`,
    top: `${(y - view.y) * view.zoom * 100}%`,
    width: `${width * view.zoom * 100}%`,
    height: `${height * view.zoom * 100}%`,
  };
  if (failed)
    return (
      <span
        className="absolute grid place-items-center overflow-hidden bg-neutral-100 p-1 text-center text-xs text-neutral-800"
        style={style}
      >
        {t('board.photoFailed')}
      </span>
    );

  return url ? (
    <img
      src={url}
      alt={t('board.photo')}
      className="pointer-events-none absolute object-contain"
      style={style}
    />
  ) : null;
}

export function BoardPanel({
  lessonId,
  userId,
  tutor,
  editable,
  planned,
}: {
  lessonId: number;
  userId: number;
  tutor: boolean;
  editable: boolean;
  planned: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const ink = useRef<HTMLCanvasElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const draft = useRef<{ pointerId: number; stroke: Stroke } | null>(null);
  const drag = useRef<{ pointerId: number; start: Point; view: BoardView } | null>(null);
  const [view, setView] = useState(INITIAL_VIEW);
  const [tool, setTool] = useState<'draw' | 'pan'>('draw');
  const [dragging, setDragging] = useState(false);
  const panning = !editable || tool === 'pan';
  const nextStroke = useRef(0);
  const [pending, setPending] = useState<{ key: number; stroke: Stroke }[]>([]);
  const [color, setColor] = useState<string>(colors[0][0]);
  const [width, setWidth] = useState<number>(widths[0][0]);
  const [file, setFile] = useState<File | null>(null);
  const queryKey = workspaceKey(lessonId, 'board');
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => lessonWorkspace.board(lessonId, signal),
    refetchInterval: 30000,
  });
  const refresh = () => client.invalidateQueries({ queryKey });
  const stroke = useMutation({
    mutationFn: ({ stroke }: { key: number; stroke: Stroke }) =>
      lessonWorkspace.addStroke(lessonId, stroke),
    onError: (error) =>
      toast.error(
        isAxiosError(error) && error.response?.status === 409
          ? t('board.saveConflict')
          : errorMessage(error)
      ),
    onSettled: async (_data, _error, { key }) => {
      await refresh();
      setPending((items) => items.filter((item) => item.key !== key));
    },
  });
  const photo = useMutation({
    mutationFn: ({ file, point }: { file: File; point: Point }) =>
      lessonWorkspace.addPhoto(lessonId, file, point),
    onSuccess: () => setFile(null),
    onError: (error) =>
      toast.error(
        isAxiosError(error) && error.response?.status === 409
          ? t('board.saveConflict')
          : isAxiosError(error) && [400, 413].includes(error.response?.status || 0)
            ? t('board.photoHint')
            : errorMessage(error)
      ),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => lessonWorkspace.removeBoardItem(lessonId, id),
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: refresh,
  });

  useLayoutEffect(() => {
    draw(
      ink.current,
      [
        ...(query.data || []).flatMap((item) => (item.kind === 'stroke' ? [item.content] : [])),
        ...pending.map((item) => item.stroke),
      ],
      view
    );
    draw(preview.current, draft.current ? [draft.current.stroke] : [], view);
  }, [query.data, pending, view]);
  useLayoutEffect(() => {
    if (editable) return;
    draft.current = null;
    setFile(null);
    draw(preview.current, [], INITIAL_VIEW);
  }, [editable]);

  function begin(event: PointerEvent<HTMLCanvasElement>) {
    if (draft.current || drag.current || event.button !== 0 || !event.isPrimary) return;
    const start = position(event);
    if (panning) {
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointerId: event.pointerId, start, view };
      setDragging(true);
      return;
    }

    if (photo.isPending) return;
    const point = boardPoint(view, start);
    if (file) {
      photo.mutate({ file, point });
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    draft.current = { pointerId: event.pointerId, stroke: { points: [point], color, width } };
    draw(preview.current, [draft.current.stroke], view);
  }

  function extend(event: PointerEvent<HTMLCanvasElement>) {
    const pointer = position(event);
    if (drag.current?.pointerId === event.pointerId) {
      const { view: initial, start } = drag.current;
      setView(
        viewport(
          initial.x + (start[0] - pointer[0]) / initial.zoom,
          initial.y + (start[1] - pointer[1]) / initial.zoom,
          initial.zoom
        )
      );
      return;
    }

    if (draft.current?.pointerId !== event.pointerId) return;
    const current = draft.current.stroke;
    const point = boardPoint(view, pointer);
    const previous = current.points.at(-1)!;
    if (point[0] === previous[0] && point[1] === previous[1]) return;
    if (current.points.length >= 128)
      current.points = current.points.filter((_point, index) => index % 2 === 0 || index === 127);

    current.points.push(point);
    draw(preview.current, [current], view);
  }

  function finish(event: PointerEvent<HTMLCanvasElement>, save: boolean) {
    if (drag.current?.pointerId === event.pointerId) {
      if (save) extend(event);
      drag.current = null;
      setDragging(false);
      return;
    }

    if (draft.current?.pointerId !== event.pointerId) return;
    if (save && editable) {
      extend(event);
      const item = { key: nextStroke.current++, stroke: draft.current.stroke };
      setPending((items) => [...items, item]);
      stroke.mutate(item);
    }
    draft.current = null;
    draw(preview.current, [], view);
  }

  function changeZoom(factor: number) {
    if (!draft.current && !drag.current)
      setView((current) => zoomAtCenter(current, current.zoom * factor));
  }

  const last = query.data?.filter((item) => tutor || item.authorId === userId).at(-1);

  return (
    <Card id="lesson-board" className="space-y-3 scroll-mt-24">
      <h2 className="section-title">{t('board.title')}</h2>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError && !query.data ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label={t('board.navigation')}
          >
            {editable && (
              <>
                <Button
                  size="sm"
                  variant={!panning ? 'secondary' : 'ghost'}
                  aria-pressed={!panning}
                  onClick={() => setTool('draw')}
                >
                  <Pencil aria-hidden />
                  {t('board.draw')}
                </Button>
                <Button
                  size="sm"
                  variant={panning ? 'secondary' : 'ghost'}
                  aria-pressed={panning}
                  onClick={() => setTool('pan')}
                >
                  <Hand aria-hidden />
                  {t('board.pan')}
                </Button>
              </>
            )}
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('board.zoomOut')}
              disabled={view.zoom <= MIN_ZOOM}
              onClick={() => changeZoom(1 / 1.25)}
            >
              <Minus aria-hidden />
            </Button>
            <span
              className="min-w-12 text-center text-sm tabular-nums"
              aria-label={t('board.zoom')}
            >
              {Math.round(view.zoom * 100)}%
            </span>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('board.zoomIn')}
              disabled={view.zoom >= MAX_ZOOM}
              onClick={() => changeZoom(1.25)}
            >
              <Plus aria-hidden />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (!draft.current && !drag.current) setView(fitBoard(query.data || []));
              }}
            >
              <Maximize aria-hidden />
              {t('board.fit')}
            </Button>
          </div>
          {panning && <p className="text-sm text-muted-foreground">{t('board.panHint')}</p>}
          {editable ? (
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label={t('board.color')} className="flex flex-wrap gap-1">
                {colors.map(([value, name]) => (
                  <Button
                    key={value}
                    size="icon"
                    variant={color === value ? 'secondary' : 'ghost'}
                    aria-label={t(name)}
                    aria-pressed={color === value}
                    onClick={() => setColor(value)}
                  >
                    <span className="size-5 rounded-full" style={{ backgroundColor: value }} />
                  </Button>
                ))}
              </div>
              <select
                aria-label={t('board.width')}
                className="min-h-11 max-w-full rounded-md border border-control bg-background px-2 text-sm"
                value={width}
                onChange={(event) => setWidth(Number(event.target.value))}
              >
                {widths.map(([value, name]) => (
                  <option key={value} value={value}>
                    {t(name)}
                  </option>
                ))}
              </select>
              <input
                ref={picker}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  event.target.value = '';
                  if (!selected) return;
                  if (selected.size > 5 * 1024 * 1024) {
                    toast.error(t('board.photoHint'));
                    return;
                  }
                  setFile(selected);
                  setTool('draw');
                }}
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={photo.isPending}
                onClick={() => picker.current?.click()}
              >
                <ImagePlus aria-hidden />
                {t('board.addPhoto')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={!last || pending.length > 0 || remove.isPending}
                onClick={() => last && remove.mutate(last.id)}
              >
                <Undo2 aria-hidden />
                {t(tutor ? 'board.removeLast' : 'board.undo')}
              </Button>
            </div>
          ) : (
            planned && <p className="text-sm text-muted-foreground">{t('board.joinHint')}</p>
          )}
          {editable && !panning && file && (
            <div
              className="flex flex-wrap items-center gap-2 rounded-md bg-muted p-2 text-sm"
              role="status"
            >
              <span className="break-all">
                {t(photo.isPending ? 'board.uploading' : 'board.place', { name: file.name })}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={photo.isPending}
                onClick={() => photo.mutate({ file, point: boardPoint(view, [0.5, 0.5]) })}
              >
                {t('board.center')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={photo.isPending}
                onClick={() => setFile(null)}
              >
                {t('Отмена')}
              </Button>
            </div>
          )}
          <div
            className="relative aspect-video overflow-hidden rounded-lg border border-border bg-white"
            style={{
              backgroundImage: 'radial-gradient(circle, #dce1e8 0.9px, transparent 0.9px)',
              backgroundSize: `${18 * view.zoom}px ${18 * view.zoom}px`,
            }}
          >
            {query.data?.map((item) =>
              item.kind === 'image' ? (
                <BoardPhoto key={item.id} item={item} lessonId={lessonId} view={view} />
              ) : null
            )}
            <canvas
              ref={ink}
              width={WIDTH}
              height={HEIGHT}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 size-full"
            />
            <canvas
              ref={preview}
              width={WIDTH}
              height={HEIGHT}
              aria-label={t('board.canvas')}
              tabIndex={0}
              className={`absolute inset-0 size-full touch-none focus-visible:outline-2 focus-visible:-outline-offset-2 ${panning ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-crosshair'}`}
              onKeyDown={(event) => {
                if (draft.current || drag.current) return;
                const offsets: Record<string, Point> = {
                  ArrowLeft: [-0.15, 0],
                  ArrowRight: [0.15, 0],
                  ArrowUp: [0, -0.15],
                  ArrowDown: [0, 0.15],
                };
                const offset = offsets[event.key];
                if (!offset) return;
                event.preventDefault();
                setView((current) =>
                  viewport(
                    current.x + offset[0] / current.zoom,
                    current.y + offset[1] / current.zoom,
                    current.zoom
                  )
                );
              }}
              onPointerDown={begin}
              onPointerMove={extend}
              onPointerUp={(event) => finish(event, true)}
              onPointerCancel={(event) => finish(event, false)}
              onLostPointerCapture={(event) => finish(event, false)}
            />
          </div>
        </>
      )}
    </Card>
  );
}
