import { useI18n } from '@/i18n';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, PeriodChart, count, dateLabel, periodInterval } from './AnalyticsCharts';
import { AnalyticsHotspotHeatmap } from './AnalyticsHotspotHeatmap';
import { AnalyticsLanguages } from './AnalyticsLanguages';
import './analyticsOverview.css';

export function AnalyticsMetrics({ snapshot }: { snapshot: RepositoryAnalyticsSnapshot }) {
  const { t, locale } = useI18n();
  const project = snapshot.sections.includes('project');
  const rows = [
    [t('ui.analyticsOverview.commits'), count(snapshot.totals.commits, locale)],
    [t('ui.analyticsOverview.contributors'), count(snapshot.totals.contributors, locale)],
    [t('ui.analyticsOverview.localBranches'), count(snapshot.refs.filter((ref) => !ref.remote).length, locale)],
    [t('ui.analyticsOverview.remoteBranches'), count(snapshot.refs.filter((ref) => ref.remote).length, locale)],
    [t('ui.analyticsOverview.tags'), count(snapshot.tags.length, locale)],
    [t('ui.analyticsOverview.files'), project ? count(snapshot.project.files, locale) : '…'],
    [t('ui.analyticsOverview.textLines'), project ? count(snapshot.project.lines, locale) : '…'],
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
  const { t, locale } = useI18n();
  return (
    <div className="analytics-overview">
      <AnalyticsMetrics snapshot={snapshot} />
      <section className="analytics-section analytics-overview-activity">
        <div className="analytics-overview-section-heading">
          <h3>{t('ui.analyticsOverview.activity')}</h3>
          <p className="analytics-description">
            {t('ui.analyticsOverview.activitySummary', {
              start: dateLabel(snapshot.totals.firstActivity, locale, t),
              end: dateLabel(snapshot.totals.lastActivity, locale, t),
              commits: t('ui.counts.filteredCommits', { count: snapshot.filteredCommits, value: count(snapshot.filteredCommits, locale) }),
              merges: t('ui.counts.mergeCommits', { count: snapshot.totals.merges, value: count(snapshot.totals.merges, locale) }),
            })}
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
                {t('ui.analyticsOverview.additionalTags', { count: count(snapshot.tags.filter((tag) => tag.version).length - 5, locale) })}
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
