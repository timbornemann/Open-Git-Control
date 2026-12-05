import { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { AnalyticsChanges, AnalyticsDetailRequest, AnalyticsDetails, RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, AnalyticsTable, count, dateLabel } from './AnalyticsCharts';
import { AnalyticsCouplingView } from './AnalyticsCouplingView';
import { AnalyticsHotspotHeatmap } from './AnalyticsHotspotHeatmap';
import { AnalyticsSkeleton } from './AnalyticsSkeleton';

type Kind = Exclude<AnalyticsDetailRequest['kind'], 'commits'>;
type Props = {
  snapshot: RepositoryAnalyticsSnapshot;
  kind: Kind;
  onFile: (path: string, hash: string) => void;
  onPath: (path: string) => void;
};
const fallbackRows = (snapshot: RepositoryAnalyticsSnapshot, kind: Kind): AnalyticsDetails['items'] => {
  if (kind === 'comparison') return snapshot.comparison?.paths ?? [];
  if (kind === 'directories') return snapshot.directories;
  return snapshot.hotspots;
};
export function AnalyticsDetailsView({ snapshot, kind, onFile, onPath }: Props) {
  return kind === 'coupling' ? (
    <AnalyticsCouplingView snapshot={snapshot} onPath={onPath} />
  ) : (
    <PaginatedAnalyticsDetails snapshot={snapshot} kind={kind} onFile={onFile} onPath={onPath} />
  );
}
function PaginatedAnalyticsDetails({ snapshot, kind, onFile, onPath }: Props) {
  const { t, locale } = useI18n();
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AnalyticsDetails | null>(null);
  const [pending, setPending] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setPending(true);
    void gitClient
      .getRepositoryAnalyticsDetails({ repoPath: snapshot.repoPath, snapshotId: snapshot.id, kind, offset: page * 50, limit: 50 })
      .then((result) => {
        if (active) {
          if (result.success && result.data) {
            const lastPage = Math.max(0, Math.ceil(result.data.total / 50) - 1);
            if (page > lastPage) setPage(lastPage);
            else setData(result.data);
          }
          setPending(false);
        }
      })
      .catch(() => {
        if (active) {
          setPending(false);
        }
      });
    return () => {
      active = false;
    };
  }, [snapshot.id, snapshot.savedAt, snapshot.repoPath, kind, page, retry]);
  const rows = (data?.items ?? fallbackRows(snapshot, kind).slice(page * 50, (page + 1) * 50)).filter((row): row is AnalyticsChanges => 'changes' in row);
  if (!rows.length && pending) return <AnalyticsSkeleton layout="rows" label={t('ui.analyticsDetails.loadingDetails')} />;
  const total = data?.total ?? fallbackRows(snapshot, kind).length;
  const heatmap = kind === 'hotspots' || kind === 'directories';
  const headings = [
    kind === 'directories' ? t('ui.analyticsDetails.directory') : t('ui.analyticsDetails.file'),
    t('ui.analyticsDetails.changes'),
    '+ / −',
    t('ui.analyticsDetails.people'),
    t('ui.analyticsDetails.lastChange'),
    t('ui.analyticsDetails.actions'),
  ];
  return (
    <>
      {heatmap ? (
        <AnalyticsHotspotHeatmap
          rows={rows.filter((row): row is AnalyticsChanges => 'changes' in row)}
          maxChanges={Math.max(0, ...(kind === 'directories' ? snapshot.directories : snapshot.hotspots).map((row) => row.changes))}
          directory={kind === 'directories'}
          onFile={onFile}
          onPath={onPath}
        />
      ) : (
        <AnalyticsTable headings={headings}>
          {rows
            .filter((row): row is AnalyticsChanges => 'changes' in row)
            .map((row) => (
              <ChangeRow key={row.path} row={row} directory={false} onFile={onFile} onPath={onPath} />
            ))}
        </AnalyticsTable>
      )}
      {!rows.length && <AnalyticsEmpty>{t('ui.analyticsDetails.noEntriesForThisSelection')}</AnalyticsEmpty>}
      <div className="analytics-pagination">
        <span>
          {total ? `${count(page * 50 + 1, locale)}–${count(Math.min(total, (page + 1) * 50), locale)} / ${count(total, locale)}` : '0'}
          {!data && total >= 100 ? t('ui.analyticsDetails.savedPreview2') : ''}
        </span>
        <Button size="xs" disabled={page === 0 || pending} onClick={() => setPage((value) => value - 1)}>
          {t('ui.analyticsDetails.previous')}
        </Button>
        <Button size="xs" disabled={(page + 1) * 50 >= total || pending} onClick={() => setPage((value) => value + 1)}>
          {t('ui.common.next')}
        </Button>
        {!data && !pending && (
          <Button size="xs" onClick={() => setRetry((value) => value + 1)}>
            {t('ui.analyticsDetails.loadDetails')}
          </Button>
        )}
      </div>
    </>
  );
}
function ChangeRow({ row, directory, onFile, onPath }: { row: AnalyticsChanges; directory: boolean; onFile: Props['onFile']; onPath: Props['onPath'] }) {
  const { t, locale } = useI18n();
  return (
    <tr>
      <td title={row.path}>
        <button className="analytics-link" onClick={() => (directory ? onPath(row.path === '.' ? '' : row.path) : onFile(row.path, row.hash))}>
          {row.path}
        </button>
        {row.oldPath && <small>← {row.oldPath}</small>}
      </td>
      <td>{count(row.changes, locale)}</td>
      <td>
        {row.binary && !row.additions && !row.deletions ? (
          t('ui.analyticsDetails.binaryLfs')
        ) : (
          <>
            <span className="analytics-added">+{count(row.additions, locale)}</span> /{' '}
            <span className="analytics-deleted">−{count(row.deletions, locale)}</span>
          </>
        )}
      </td>
      <td>{count(row.authors, locale)}</td>
      <td>{dateLabel(row.lastChanged, locale, t)}</td>
      <td>
        <button className="analytics-link" onClick={() => onPath(row.path === '.' ? '' : row.path)}>
          {t('ui.analyticsDetails.analyze')}
        </button>
      </td>
    </tr>
  );
}
