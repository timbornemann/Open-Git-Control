import { useI18n } from '@/i18n';
import type { AnalyticsComparison } from '@/shared/ipc/repositoryAnalytics';
import { count, percent, percentWidth } from './AnalyticsCharts';

export function ComparisonLineChanges({ comparison }: { comparison: AnalyticsComparison }) {
  const { t, locale } = useI18n();
  const total = comparison.additions + comparison.deletions;
  const added = total ? comparison.additions / total : 0;
  const deleted = total ? comparison.deletions / total : 0;
  const rows = [
    { label: t('ui.analyticsComparisonCharts.added'), value: comparison.additions, share: added, className: 'is-added', sign: '+' },
    { label: t('ui.analyticsComparisonCharts.deleted'), value: comparison.deletions, share: deleted, className: 'is-deleted', sign: '−' },
  ];
  return (
    <section className="analytics-comparison-panel">
      <h4>{t('ui.analyticsComparisonCharts.lineChanges')}</h4>
      <p>{t('ui.analyticsComparisonCharts.netChangesToCommittedTextFiles')}</p>
      <div className="analytics-comparison-lines">
        <div
          className="analytics-comparison-ring"
          role="img"
          aria-label={t('ui.analyticsComparisonCharts.additionsAddedDeletionsDeletedLines', {
            additions: count(comparison.additions, locale),
            deletions: count(comparison.deletions, locale),
          })}
        >
          <svg viewBox="0 0 160 160" aria-hidden="true">
            <circle cx="80" cy="80" r="64" className="analytics-comparison-ring-track" />
            <circle cx="80" cy="80" r="64" pathLength="100" className="is-added" strokeDasharray={`${added * 100} 100`} />
            <circle cx="80" cy="80" r="64" pathLength="100" className="is-deleted" strokeDasharray={`${deleted * 100} 100`} strokeDashoffset={-added * 100} />
          </svg>
          <div>
            <strong title={count(total, locale)}>{count(total, locale)}</strong>
            <span>{t('ui.analyticsComparisonCharts.changedLines')}</span>
          </div>
        </div>
        <dl className="analytics-comparison-line-legend">
          {rows.map((row) => (
            <div key={row.className} className={row.className}>
              <dt>
                <i aria-hidden="true" />
                {row.label}
              </dt>
              <dd>
                <strong>
                  {row.sign}
                  {count(row.value, locale)}
                </strong>
                <span>{percent(row.share, locale)}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {!total && <p>{t('ui.analyticsComparisonCharts.noTextLineChanges')}</p>}
    </section>
  );
}

export function ComparisonFileChanges({ comparison }: { comparison: AnalyticsComparison }) {
  const { t, locale } = useI18n();
  const summary = comparison.summary!;
  const rows = [
    { label: t('ui.analyticsComparisonCharts.added3'), value: summary.fileChanges.added, className: 'is-added' },
    { label: t('ui.analyticsComparisonCharts.modified'), value: summary.fileChanges.modified, className: 'is-modified' },
    { label: t('ui.analyticsComparisonCharts.deleted'), value: summary.fileChanges.deleted, className: 'is-deleted' },
    { label: t('ui.analyticsComparisonCharts.renamed'), value: summary.fileChanges.renamed, className: 'is-renamed' },
  ];
  return (
    <section className="analytics-comparison-panel">
      <h4>{t('ui.analyticsComparisonCharts.fileChanges')}</h4>
      <p>{t('ui.analyticsComparisonCharts.typesOfChangesBetweenTheTwoProject')}</p>
      <ul className="analytics-comparison-file-bars">
        {rows.map((row) => {
          const share = comparison.files ? row.value / comparison.files : 0;
          return (
            <li key={row.className} className={row.className}>
              <div>
                <span>{row.label}</span>
                <strong>{count(row.value, locale)}</strong>
                <small>{percent(share, locale)}</small>
              </div>
              <div className="analytics-comparison-track" aria-hidden="true">
                <span style={{ width: percentWidth(share) }} />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="analytics-comparison-content-types">
        <span>{t('ui.counts.textFiles', { count: summary.textFiles, value: count(summary.textFiles, locale) })}</span>
        <span title={t('ui.analyticsComparisonCharts.binaryFilesLfsContentSymlinksAndSubmodules')}>
          {t('ui.counts.otherEntries', { count: summary.nonTextFiles, value: count(summary.nonTextFiles, locale) })}
        </span>
      </p>
    </section>
  );
}

export function ComparisonAreas({ comparison }: { comparison: AnalyticsComparison }) {
  const { t, locale } = useI18n();
  const areas = comparison.summary!.areas;
  const rows = areas.slice(0, 5);
  if (areas.length > 5)
    rows.push(
      areas
        .slice(5)
        .reduce(
          (sum, row) => ({ path: '', files: sum.files + row.files, additions: sum.additions + row.additions, deletions: sum.deletions + row.deletions }),
          { path: '', files: 0, additions: 0, deletions: 0 },
        ),
    );
  return (
    <section className="analytics-comparison-panel analytics-comparison-areas">
      <h4>{t('ui.analyticsComparisonCharts.affectedProjectAreas')}</h4>
      <p>{t('ui.analyticsComparisonCharts.changedFilesGroupedByTopLevelDirectory')}</p>
      {!rows.length && <p>{t('ui.analyticsComparisonCharts.bothProjectTreesContainTheSameFiles')}</p>}
      <ul>
        {rows.map((row) => (
          <li key={row.path}>
            <div className="analytics-comparison-area-heading">
              <strong>{row.path === '.' ? t('ui.analyticsComparisonCharts.projectRoot') : row.path || t('ui.analyticsComparisonCharts.otherAreas')}</strong>
              <span>
                {t('ui.analyticsComparisonCharts.fileShare', {
                  files: t('ui.counts.files', { count: row.files, value: count(row.files, locale) }),
                  percent: percent(comparison.files ? row.files / comparison.files : 0, locale),
                })}
              </span>
              <span className="analytics-comparison-area-lines">
                <span className="analytics-added">+{count(row.additions, locale)}</span>
                <span className="analytics-deleted">−{count(row.deletions, locale)}</span>
              </span>
            </div>
            <div className="analytics-comparison-track" aria-hidden="true">
              <span style={{ width: percentWidth(comparison.files ? row.files / comparison.files : 0) }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
