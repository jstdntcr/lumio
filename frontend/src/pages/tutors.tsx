import { Select } from '@/components/ui/select';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Search, SlidersHorizontal } from 'lucide-react';
import { resources } from '@/api/resources';
import { PageHeader, EmptyState, ErrorState, LoadingState } from '@/components/states';
import { TutorCard } from '@/components/tutor-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Pagination } from '@/components/pagination';
import { catalogState, sortChoices, updateCatalog } from '@/features/catalog/filters';
import { FilterPanel } from '@/features/catalog/filter-panel';

export default function TutorsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { filters, ids, sorting, offset, count } = catalogState(params);
  const [search, setSearch] = useState(filters.search || '');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setSearch(filters.search || '');
  }, [filters.search]);
  useEffect(() => {
    if (search.trim() === (filters.search || '')) return;

    const timer = setTimeout(
      () =>
        setParams((current) => updateCatalog(current, { search: search.trim() || undefined }), {
          replace: true,
        }),
      400
    );

    return () => clearTimeout(timer);
  }, [search, filters.search, setParams]);

  const query = useQuery({
    queryKey: ['public', 'tutors', offset, filters],
    queryFn: ({ signal }) => resources.tutors(offset, signal, filters),
  });
  const subjects = useQuery({
    queryKey: ['public', 'subjects'],
    queryFn: ({ signal }) => resources.subjects(signal),
  });
  const options = useQuery({
    queryKey: ['public', 'tutor-options'],
    queryFn: ({ signal }) => resources.tutorOptions(signal),
  });
  const change = (patch: Record<string, string | undefined>) =>
    setParams((current) => updateCatalog(current, patch));

  function reset() {
    setSearch('');
    setParams({});
  }

  function changeOffset(value: number) {
    const next = new URLSearchParams(params);

    if (value) next.set('offset', String(value));
    else next.delete('offset');

    setParams(next);
  }

  function panel() {
    return (
      <>
        {subjects.isError ? (
          <ErrorState retry={() => void subjects.refetch()} />
        ) : subjects.isPending ? (
          <LoadingState />
        ) : (
          <FilterPanel
            subjects={subjects.data}
            options={options.data}
            filters={filters}
            selected={ids}
            onChange={change}
            onReset={reset}
          />
        )}
        {options.isError && (
          <div className="mt-4">
            <ErrorState message={t('catalog.optionsError')} retry={() => void options.refetch()} />
          </div>
        )}
      </>
    );
  }

  return (
    <div className="page">
      <PageHeader
        title={t('Репетиторы')}
        description={t('Познакомьтесь с преподавателями и предметами, которые они ведут.')}
      />
      <div className="grid items-start gap-7 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside aria-label={t('catalog.filters')} className="hidden lg:block">
          <Card className="p-5">
            <h2 className="section-title mb-6">{t('catalog.filters')}</h2>
            {panel()}
          </Card>
        </aside>
        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="field min-w-0 flex-1 basis-52">
              <label className="label" htmlFor="catalog-search">
                {t('landing.search.query')}
              </label>
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-3.5 left-4 size-5 text-muted-foreground"
                />
                <Input
                  id="catalog-search"
                  type="search"
                  maxLength={120}
                  value={search}
                  placeholder={t('landing.search.placeholder')}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-12"
                />
              </div>
            </div>
            <div className="field">
              <label className="label" htmlFor="catalog-sort">
                {t('catalog.sort')}
              </label>
              <Select
                id="catalog-sort"
                value={sorting}
                onValueChange={(value) => {
                  const [sort, order] = value.split(':');

                  change({ sort, order });
                }}
                options={sortChoices.map(([value, key]) => ({
                  value,
                  label: t(key),
                }))}
              />
            </div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button variant="secondary" className="lg:hidden">
                  <SlidersHorizontal aria-hidden />
                  {t('catalog.filters')}
                  {count > 0 && ` · ${count}`}
                </Button>
              </DialogTrigger>
              <DialogContent className="top-0 right-0 left-auto h-dvh max-h-dvh w-[min(100%,24rem)] max-w-none translate-x-0 translate-y-0 rounded-r-none rounded-l-xl">
                <DialogTitle className="section-title pr-8">{t('catalog.filters')}</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  {t('catalog.filterHint')}
                </DialogDescription>
                {panel()}
                <Button onClick={() => setOpen(false)}>{t('catalog.show')}</Button>
              </DialogContent>
            </Dialog>
          </div>
          {count > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-card p-4">
              <p className="min-w-0 flex-1 break-words text-sm">
                {t('landing.catalog.filtered')}
                {filters.search && ` · ${filters.search}`}
                {filters.city && ` · ${filters.city}`}
              </p>
              <Button variant="secondary" size="sm" onClick={reset}>
                {t('landing.catalog.reset')}
              </Button>
            </div>
          )}
          {query.isPending ? (
            <LoadingState />
          ) : query.isError ? (
            <ErrorState retry={() => void query.refetch()} />
          ) : (
            <>
              {!query.data.items.length ? (
                <EmptyState
                  title={t(count ? 'landing.catalog.empty' : 'Репетиторов пока нет')}
                  description={t(
                    count
                      ? 'landing.catalog.emptyDescription'
                      : 'Здесь появятся преподаватели, доступные на платформе.'
                  )}
                />
              ) : (
                <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {query.data.items.map((tutor) => (
                    <TutorCard key={tutor.id} tutor={tutor} />
                  ))}
                </div>
              )}
              <Pagination {...query.data} onChange={changeOffset} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
