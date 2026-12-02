import { useI18n } from '@/i18n';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, PeriodChart, count, dateLabel, periodInterval } from './AnalyticsCharts';
import { AnalyticsHotspotHeatmap } from './AnalyticsHotspotHeatmap';
import { AnalyticsLanguages } from './AnalyticsLanguages';
import './analyticsOverview.css';

export function AnalyticsMetrics({ snapshot }: { snapshot: RepositoryAnalyticsSnapshot }) {
  const { t } = useI18n();
  const project = snapshot.sections.includes('project');
  const rows = [
    ['Commits', count(snapshot.totals.commits)],
    [t('ui.analyticsOverview.contributors'), count(snapshot.totals.contributors)],
    [t('ui.analyticsOverview.localBranches'), count(snapshot.refs.filter((ref) => !ref.remote).length)],
    [t('ui.analyticsOverview.remoteBranches'), count(snapshot.refs.filter((ref) => ref.remote).length)],
    ['Tags', count(snapshot.tags.length)],
    [t('ui.analyticsOverview.files'), project ? count(snapshot.project.files) : '…'],
    [t('ui.analyticsOverview.textLines'), project ? count(snapshot.project.lines) : '…'],
  ];
  return (
    <dl className="analytics-metrics analytics-metrics--segments">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
type Props = {
  snapshot: RepositoryAnalyticsSnapshot;
  onPeriod: (date: string) => void;
  onPath: (path: string) => void;
  onVersion: (tag: string) => void;
  onFile: (path: string, hash: string) => void;
};
export function AnalyticsOverview({ snapshot, onPeriod, onPath, onVersion, onFile }: Props) {
  const { t } = useI18n();
  return (
    <div className="analytics-overview">
      <AnalyticsMetrics snapshot={snapshot} />
      <section className="analytics-section analytics-overview-activity">
        <div className="analytics-overview-section-heading">
          <h3>{t('ui.analyticsOverview.activity')}</h3>
          <p className="analytics-description">
            {dateLabel(snapshot.totals.firstActivity)} → {dateLabel(snapshot.totals.lastActivity)} · {count(snapshot.filteredCommits)}{' '}
            {t('ui.analyticsOverview.commitsInFilter')} · {count(snapshot.totals.merges)} {t('ui.analyticsOverview.mergeCommitsInHistory')}
          </p>
        </div>
        <PeriodChart periods={snapshot.periods} interval={periodInterval(snapshot)} onSelect={onPeriod} />
      </section>
      <div className="analytics-overview-summaries">
        <AnalyticsLanguages snapshot={snapshot} compact />
        <section className="analytics-section analytics-overview-hotspots">
          <h3>{t('ui.analyticsOverview.changeHotspots')}</h3>
          <p className="analytics-description analytics-overview-hint">{t('ui.analyticsOverview.frequentChangesDoNotMeasureCodeComplexity')}</p>
          <AnalyticsHotspotHeatmap rows={snapshot.hotspots.slice(0, 48)} preview onFile={onFile} onPath={onPath} />
          {!snapshot.hotspots.length && <AnalyticsEmpty>{t('ui.analyticsOverview.noEntriesForThisSelection')}</AnalyticsEmpty>}
        </section>
      </div>
      <section className="analytics-section analytics-overview-versions">
        <h3>{t('ui.analyticsOverview.versions')}</h3>
        <div className="analytics-versions">
          {snapshot.tags
            .filter((tag) => tag.version)
            .slice(0, 5)
            .map((tag) => (
              <button key={tag.name} className="analytics-link" title={`${tag.name} · ${tag.oid.slice(0, 8)}`} onClick={() => onVersion(tag.name)}>
                {tag.name}
              </button>
            ))}
          {snapshot.tags.filter((tag) => tag.version).length > 5 && (
            <select
              className="ui-field"
              aria-label={t('ui.analyticsOverview.compareOtherVersions')}
              value=""
              onChange={(event) => onVersion(event.target.value)}
            >
              <option value="">
                + {count(snapshot.tags.filter((tag) => tag.version).length - 5)} {t('ui.analyticsOverview.more')}
              </option>
              {snapshot.tags
                .filter((tag) => tag.version)
                .slice(5)
                .map((tag) => (
                  <option key={tag.name} value={tag.name}>
                    {tag.name}
                  </option>
                ))}
            </select>
          )}
          {!snapshot.tags.some((tag) => tag.version) && <span>{t('ui.analyticsOverview.noLocalVersionTagsAvailable')}</span>}
        </div>
      </section>
    </div>
  );
}
