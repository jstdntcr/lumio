import type { BoardItem, Point } from '@/api/lesson-workspace';

const MIN = -2;
const MAX = 3;
export const MIN_ZOOM = 1 / (MAX - MIN);
export const MAX_ZOOM = 3;
export const INITIAL_VIEW = { x: 0, y: 0, zoom: 1 };

export type BoardView = typeof INITIAL_VIEW;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function viewport(x: number, y: number, zoom: number): BoardView {
  const scale = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const end = MAX - 1 / scale;

  return { x: clamp(x, MIN, end), y: clamp(y, MIN, end), zoom: scale };
}

export function zoomAtCenter(view: BoardView, zoom: number): BoardView {
  const scale = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
  const shift = (1 / view.zoom - 1 / scale) / 2;

  return viewport(view.x + shift, view.y + shift, scale);
}

export function boardPoint(view: BoardView, [x, y]: Point): Point {
  const round = (point: number) => Math.round(clamp(point, MIN, MAX) * 10000) / 10000;

  return [round(view.x + clamp(x, 0, 1) / view.zoom), round(view.y + clamp(y, 0, 1) / view.zoom)];
}

export function fitBoard(items: BoardItem[]): BoardView {
  if (!items.length) return INITIAL_VIEW;

  let minX = MAX;
  let minY = MAX;
  let maxX = MIN;
  let maxY = MIN;
  for (const item of items) {
    const points =
      item.kind === 'stroke'
        ? item.content.points
        : [
            [item.content.x, item.content.y],
            [item.content.x + item.content.width, item.content.y + item.content.height],
          ];
    for (const [x, y] of points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }

  const size = Math.min(MAX - MIN, Math.max(1, maxX - minX + 0.1, maxY - minY + 0.1));
  return viewport((minX + maxX - size) / 2, (minY + maxY - size) / 2, 1 / size);
}
