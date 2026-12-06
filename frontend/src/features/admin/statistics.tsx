import { useId, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/api/client';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { AdminStats, Locale } from '@/api/types';
import { intlLocales } from '@/i18n';
import { resources } from '@/api/resources';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingState } from '@/components/states';
import { roleLabels, roles } from './common';
import { statusLabels } from '@/features/cabinet/lesson-card';

function Chart({
  title,
  data,
  field,
}: {
  title: string;
  data: AdminStats['series'];
  field: 'registrations' | 'done' | 'participants';
}) {
  const { t } = useTranslation();
  const id = useId();
  const maximum = Math.max(1, ...data.map((row) => row[field]));
  const step = 800 / Math.max(1, data.length);

  return (
    <Card className="space-y-3">
      <h2 className="min-h-12 font-sans text-base font-semibold leading-snug">{title}</h2>
      <p aria-hidden className="text-right text-xs text-muted-foreground">
        {maximum}
      </p>
      <svg role="img" aria-labelledby={id} viewBox="0 0 840 160" className="w-full">
        <title id={id}>{title}</title>
        <line x1="20" y1="150" x2="820" y2="150" stroke="currentColor" opacity=".2" />
        {data.map((row, index) => (
          <rect
            key={row.date}
            x={20 + index * step + step * 0.15}
            y={150 - (row[field] / maximum) * 140}
            width={Math.max(1, step * 0.7)}
            height={(row[field] / maximum) * 140}
            rx="1"
            className="fill-primary"
          >
            <title>
              {row.date}: {row[field]}
            </title>
          </rect>
        ))}
      </svg>
      <div aria-hidden className="flex justify-between gap-2 text-xs text-muted-foreground">
        <span>{data[0]?.date}</span>
        <span>{data.at(-1)?.date}</span>
      </div>
      <p className="text-sm text-muted-foreground">{t('admin.chartUtc')}</p>
    </Card>
  );
}

export function AdminStatistics() {
  const { t, i18n } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  async function download(format: 'csv' | 'json') {
    if (exporting) return;
    setExporting(true);
    setExportError('');
    try {
      const blob = await resources.exportAdminStats(days, format);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `lumio-statistics-${days}-days.${format}`;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (error) {
      setExportError(errorMessage(error));
    } finally {
      setExporting(false);
    }
  }
  const [params, setParams] = useSearchParams();
  const days = ['7', '30', '90'].includes(params.get('days') || '')
    ? Number(params.get('days'))
    : 30;
  const query = useQuery({
    queryKey: ['private', 'admin', 'stats', days],
    queryFn: ({ signal }) => resources.adminStats(days, signal),
    refetchInterval: 60000,
  });
  const number = (value: number) =>
    new Intl.NumberFormat(intlLocales[(i18n.resolvedLanguage || 'ru') as Locale]).format(value);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(['csv', 'json'] as const).map((format) => (
          <Button
            key={format}
            variant="secondary"
            disabled={exporting || !query.data}
            onClick={() => void download(format)}
          >
            <Download aria-hidden />
            {t('admin.export')} {format.toUpperCase()}
          </Button>
        ))}
      </div>
      {exportError && (
        <p role="alert" className="text-destructive">
          {exportError}
        </p>
      )}
      <div className="field max-w-xs">
        <label className="label" htmlFor="admin-stat-period">
          {t('admin.period')}
        </label>
        <Select
          id="admin-stat-period"
          value={String(days)}
          onValueChange={(value) => setParams({ days: value })}
          options={[7, 30, 90].map((value) => ({
            value: String(value),
            label: t('admin.days', { count: value }),
          }))}
        />
      </div>
      {query.isPending ? (
        <LoadingState />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {(
              [
                'users',
                'activeUsers',
                'blockedUsers',
                'subjects',
                'lessons',
                'pendingBookings',
                'registrations',
                'activeParticipants',
              ] as const
            ).map((key) => (
              <Card key={key} className="space-y-2">
                <h2 className="text-sm text-muted-foreground">{t(`admin.total.${key}`)}</h2>
                <p className="text-3xl font-semibold tabular-nums">
                  {number(query.data.totals[key])}
                </p>
              </Card>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">{t('admin.activityHint')}</p>
          <div className="grid gap-4 xl:grid-cols-3">
            <Chart
              title={t('admin.registrationsChart')}
              data={query.data.series}
              field="registrations"
            />
            <Chart title={t('admin.lessonsChart')} data={query.data.series} field="done" />
            <Chart title={t('admin.activityChart')} data={query.data.series} field="participants" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <h2 className="section-title">{t('admin.rolesChart')}</h2>
              <dl className="mt-3 divide-y">
                {roles.map((role) => (
                  <div key={role} className="flex justify-between gap-3 py-3">
                    <dt>{t(roleLabels[role])}</dt>
                    <dd className="font-semibold tabular-nums">{number(query.data.roles[role])}</dd>
                  </div>
                ))}
              </dl>
            </Card>
            <Card>
              <h2 className="section-title">{t('admin.statusesChart')}</h2>
              <dl className="mt-3 divide-y">
                {Object.entries(query.data.lessonStatuses).map(([status, value]) => (
                  <div key={status} className="flex justify-between gap-3 py-3">
                    <dt>{t(statusLabels[status as keyof typeof statusLabels])}</dt>
                    <dd className="font-semibold tabular-nums">{number(value)}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>
          <details className="rounded-md border p-4">
            <summary className="cursor-pointer font-semibold">{t('admin.dailyData')}</summary>
            <div className="admin-table-wrap mt-4">
              <table className="admin-table min-w-[36rem]">
                <caption className="sr-only">{t('admin.dailyData')}</caption>
                <thead>
                  <tr>
                    {['date', 'registrationsChart', 'lessonsChart', 'activityChart'].map((key) => (
                      <th key={key} scope="col">
                        {t(`admin.${key}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {query.data.series.map((row) => (
                    <tr key={row.date}>
                      <td>{row.date}</td>
                      <td>{number(row.registrations)}</td>
                      <td>{number(row.done)}</td>
                      <td>{number(row.participants)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
