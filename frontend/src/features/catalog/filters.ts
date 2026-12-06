import type { TutorFilters } from '@/api/types';

export const sortChoices = [
  ['rating:DESC', 'catalog.sort.rating'],
  ['hourlyRate:ASC', 'catalog.sort.cheaper'],
  ['hourlyRate:DESC', 'catalog.sort.expensive'],
  ['experienceYears:DESC', 'catalog.sort.experience'],
] as const;

const positive = (value: string | null) =>
  value && /^\d+$/.test(value) && Number.isSafeInteger(+value) && +value > 0 ? +value : undefined;
const price = (value: string | null) =>
  value !== null &&
  value.trim() &&
  Number.isFinite(+value) &&
  +value >= 0 &&
  +value <= Number.MAX_SAFE_INTEGER
    ? +value
    : undefined;

export function catalogState(params: URLSearchParams) {
  const ids = [
    ...new Set(
      (params.get('subjectIds') || params.get('subjectId') || '')
        .split(',')
        .map(positive)
        .filter((id): id is number => id !== undefined)
    ),
  ]
    .sort((a, b) => a - b)
    .slice(0, 50);
  const rawOffset = Number(params.get('offset') || 0);
  const rawRating = Number(params.get('minRating') || 0);
  const sorting = `${params.get('sort') || 'rating'}:${params.get('order') || 'DESC'}`;
  const [sort, order] = (
    sortChoices.some(([value]) => value === sorting) ? sorting : 'rating:DESC'
  ).split(':');
  const filters: TutorFilters = {
    search: params.get('search')?.trim().slice(0, 120) || undefined,
    city: params.get('city')?.trim().slice(0, 80) || undefined,
    ...(ids.length === 1 ? { subjectId: ids[0] } : ids.length ? { subjectIds: ids.join(',') } : {}),
    minPrice: price(params.get('minPrice')),
    maxPrice: price(params.get('maxPrice')),
    minRating:
      Number.isFinite(rawRating) && rawRating > 0 && rawRating <= 5 ? rawRating : undefined,
    sort,
    order,
  };

  return {
    filters,
    ids,
    sorting: `${sort}:${order}`,
    offset: Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0,
    count:
      ids.length +
      [
        filters.search,
        filters.city,
        filters.minPrice !== undefined,
        filters.maxPrice !== undefined,
        filters.minRating,
      ].filter(Boolean).length,
  };
}

export function updateCatalog(params: URLSearchParams, patch: Record<string, string | undefined>) {
  const next = new URLSearchParams(params);

  next.delete('offset');

  for (const [key, value] of Object.entries(patch))
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);

  return next;
}

export function priceInBYN(value: string, rate: number): number | undefined {
  if (!value.trim()) return undefined;

  const amount = Number(value);

  if (!Number.isFinite(amount) || amount < 0) return NaN;

  return Number((amount / rate).toFixed(6));
}
