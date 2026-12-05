import { catalogMessageAliases } from '@/components/catalogMessageAliases';
import { useCallback, useState } from 'react';
import { Button, SegmentedControl } from '@/components/ui';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import type { AnalyticsFilters } from '@/shared/ipc/repositoryAnalytics';
import { changeAnalyticsFilters, useAnalyticsFilters } from './analyticsWorkspaceState';
import { useRepositoryAnalytics } from './useRepositoryAnalytics';
import { usePublishAnalyticsToolbar } from './analyticsToolbarState';
import { AnalyticsOverview } from './AnalyticsOverview';
import { AnalyticsSkeleton } from './AnalyticsSkeleton';
import { AnalyticsContributions, periodRange } from './AnalyticsActivity';
import { AnalyticsChurn } from './AnalyticsChurn';
import { AnalyticsReleaseComparison } from './AnalyticsReleaseComparison';
import { AnalyticsTimeline } from './AnalyticsTimeline';
import { AnalyticsDetailsView } from './AnalyticsDetails';
import { AnalyticsEmpty, count } from './AnalyticsCharts';
import { analyticsSections, selectAnalyticsTab, useAnalyticsTab, type AnalyticsTab } from './analyticsNavigationState';
import './repositoryAnalytics.css';
import './analyticsControls.css';

type Props = {
  repoPath: string | null;
  refreshTrigger: number;
  busy?: boolean;
  restoring?: boolean;
  onOpenFile: (path: string, hash: string) => void;
};
export function RepositoryAnalyticsView(props: Props) {
  const { t } = useI18n();
  if (!props.repoPath && props.restoring) return <AnalyticsSkeleton />;
  if (!props.repoPath) return <AnalyticsEmpty>{t('ui.repositoryAnalyticsView.openALocalRepositoryToAnalyzeIts')}</AnalyticsEmpty>;
  return <AnalyticsDashboard key={props.repoPath} {...props} repoPath={props.repoPath} />;
}
function AnalyticsDashboard({ repoPath, refreshTrigger, busy = false, onOpenFile }: Props & { repoPath: string }) {
  const { t, locale } = useI18n();
  const filters = useAnalyticsFilters(repoPath);
  const tab = useAnalyticsTab(repoPath);
  const setTab = (value: AnalyticsTab) => selectAnalyticsTab(repoPath, value);
  const [hotspotKind, setHotspotKind] = useState<'hotspots' | 'directories'>('hotspots');
  const [showCoverage, setShowCoverage] = useState(false);
  const onFilters = useCallback((value: AnalyticsFilters) => changeAnalyticsFilters(repoPath, value), [repoPath]);
  const { snapshot, running, paused, error, reload, cancel } = useRepositoryAnalytics(repoPath, filters, refreshTrigger, busy);
  const openCoverage = useCallback(() => setShowCoverage(true), []);
  usePublishAnalyticsToolbar({
    repoPath,
    savedAt: snapshot?.savedAt,
    running,
    paused,
    failed: !!error,
    hasWarnings: !!snapshot?.warnings.length,
    reload,
    cancel,
    showCoverage: openCoverage,
  });
  const onPath = useCallback(
    (path: string) => {
      onFilters({ ...filters, path });
      selectAnalyticsTab(repoPath, 'hotspots');
    },
    [filters, onFilters, repoPath],
  );
  const onPerson = (author: string) => {
    onFilters({ ...filters, author });
    setTab('contributions');
  };
  const onPeriod = (date: string) => {
    if (snapshot) onFilters({ ...filters, ...periodRange(date, snapshot, filters.aggregation) });
    if (tab !== 'churn') setTab('contributions');
  };
  const labels = analyticsSections(t);
  const details = (kind: 'hotspots' | 'directories' | 'coupling') =>
    snapshot && <AnalyticsDetailsView key={JSON.stringify([repoPath, filters, kind])} snapshot={snapshot} kind={kind} onPath={onPath} onFile={onOpenFile} />;
  return (
    <div className="repository-analytics">
      <div
        className={`analytics-content${tab === 'overview' ? ' analytics-content--overview' : tab === 'churn' ? ' analytics-content--churn' : tab === 'coupling' ? ' analytics-content--coupling' : tab === 'timeline' ? ' analytics-content--timeline' : ''}`}
        tabIndex={0}
        aria-label={labels.find(({ id }) => id === tab)?.label}
      >
        {!snapshot && (paused || error) ? (
          <div className="analytics-empty">
            <p>{error ? t('ui.useRepositoryAnalytics.theLocalAnalysisCouldNotBeCompleted') : t('ui.repositoryAnalyticsView.analysisPaused')}</p>
            <Button size="xs" onClick={reload}>
              {paused ? t('ui.repositoryAnalyticsToolbar.resume') : t('ui.common.retry')}
            </Button>
          </div>
        ) : tab === 'timeline' ? (
          <AnalyticsTimeline repoPath={repoPath} snapshot={snapshot} filters={filters} running={!snapshot || running || busy} />
        ) : tab === 'comparison' ? (
          <AnalyticsReleaseComparison repoPath={repoPath} snapshot={snapshot} filters={filters} loading={!snapshot || running || busy} onChange={onFilters} />
        ) : !snapshot ? (
          <AnalyticsSkeleton layout={tab === 'overview' ? 'overview' : tab === 'hotspots' || tab === 'contributions' ? 'rows' : 'chart'} />
        ) : (
          <>
            {tab === 'overview' && (
              <AnalyticsOverview
                snapshot={snapshot}
                onPeriod={onPeriod}
                onPath={onPath}
                onFile={onOpenFile}
                onVersion={(compareFrom) => {
                  onFilters({ ...filters, compareFrom });
                  setTab('comparison');
                }}
              />
            )}
            {tab === 'hotspots' && (
              <section className="analytics-section analytics-hotspots">
                <div className="analytics-section-toolbar">
                  <h3>{t('ui.repositoryAnalyticsView.changeHotspots')}</h3>
                  <SegmentedControl
                    className="analytics-hotspot-grouping"
                    ariaLabel={t('ui.repositoryAnalyticsView.grouping')}
                    value={hotspotKind}
                    onChange={setHotspotKind}
                    options={[
                      { value: 'hotspots', label: t('ui.repositoryAnalyticsView.files') },
                      { value: 'directories', label: t('ui.repositoryAnalyticsView.directories') },
                    ]}
                  />
                </div>
                <p className="analytics-description">{t('ui.repositoryAnalyticsView.changeFrequencyAndLineChangesFromOrdinary')}</p>
                {details(hotspotKind)}
              </section>
            )}
            {tab === 'contributions' && (
              <AnalyticsContributions
                snapshot={snapshot}
                onPerson={onPerson}
                onPeriod={onPeriod}
                onDay={(date) => {
                  onFilters({ ...filters, since: date, until: date });
                  setTab('contributions');
                }}
              />
            )}
            {tab === 'churn' && <AnalyticsChurn snapshot={snapshot} onPeriod={onPeriod} />}
            {tab === 'coupling' && (
              <section className="analytics-section analytics-coupling-section">
                <h3>{t('ui.repositoryAnalyticsView.fileCoupling')}</h3>
                <p className="analytics-description">
                  {t('ui.repositoryAnalyticsView.whichFilesOftenChangeTogetherConnectionsAppear')}
                  {snapshot.excludedCouplingCommits > 0 && (
                    <>
                      {' '}
                      ·{' '}
                      {t('ui.repositoryAnalyticsView.commitsWithOver50FilesAreExcluded', {
                        count: snapshot.excludedCouplingCommits,
                        value: count(snapshot.excludedCouplingCommits, locale),
                      })}
                    </>
                  )}
                </p>
                {details('coupling')}
              </section>
            )}
          </>
        )}
      </div>
      <DialogFrame
        open={showCoverage && !!snapshot?.warnings.length}
        title={t('ui.repositoryAnalyticsView.coverageNotes')}
        onClose={() => setShowCoverage(false)}
        cancelLabel={t('ui.common.close')}
      >
        {snapshot?.warnings.map((warning, index) => {
          const nativeKey = `native.${snapshot.warningKeys?.[index]}`;
          const key = coverageWarningKeys.has(nativeKey) ? nativeKey : savedWarningKeys.get(warning);
          return <p key={warning}>{key ? t(key) : warning}</p>;
        })}
      </DialogFrame>
    </div>
  );
}

// Snapshots predating warningKeys contain the rendered message in their original language.
const coverageWarnings = {
  'ui.repositoryAnalyticsView.shallowRepositoryOnlyLocallyAvailableHistoryIs':
    'native.backend.repositoryAnalytics.shallowRepositoryOnlyLocallyAvailableHistoryIncluded',
  'ui.repositoryAnalyticsView.someTextFilesCouldNotBeFully': 'native.output.repositoryAnalytics.someTextFilesCouldNotFullyAttributedBlame',
};
const coverageWarningKeys = new Set(Object.values(coverageWarnings));
const savedWarningKeys = catalogMessageAliases(coverageWarnings);
