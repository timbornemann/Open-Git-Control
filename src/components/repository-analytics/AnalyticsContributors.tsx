import { useI18n } from '@/i18n';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, AnalyticsTable, count, percent, percentWidth } from './AnalyticsCharts';
import './analyticsContributors.css';

export function AnalyticsContributors({ snapshot, onPerson }: { snapshot: RepositoryAnalyticsSnapshot; onPerson: (id: string) => void }) {
  const { t, locale } = useI18n();
  const { project } = snapshot;
  const activity = new Map(snapshot.contributors.map((person) => [person.id, person]));
  const ownership = new Map(project.ownership.map((person) => [person.id, person]));
  const people = [...snapshot.contributors, ...project.ownership.filter((person) => !activity.has(person.id))].filter(
    (person) => !snapshot.filters.author || person.id === snapshot.filters.author,
  );
  const historyReady = snapshot.sections.includes('history');
  const blameReady = snapshot.sections.includes('blame');
  return (
    <section className="analytics-section analytics-contributors">
      <h3>{t('ui.analyticsContributors.contributors')}</h3>
      <p className="analytics-description">
        {t('ui.analyticsContributors.activityFollowsHistoryFiltersLastChangedLines')} <strong>{snapshot.filters.revision}</strong>.
      </p>
      {people.length ? (
        <AnalyticsTable
          scrollLabel={t('ui.analyticsContributors.contributorActivityAndLineShares')}
          headings={[
            t('ui.analyticsContributors.person'),
            t('ui.analyticsOverview.commits'),
            t('ui.analyticsContributors.merges'),
            t('ui.analyticsContributors.files'),
            t('ui.analyticsContributors.added'),
            t('ui.analyticsContributors.deleted'),
            t('ui.analyticsContributors.lastChangedLines'),
            t('ui.analyticsContributors.lineShare'),
          ]}
        >
          {people.map((person) => {
            const changes = activity.get(person.id);
            const attributed = ownership.get(person.id);
            const lines = attributed?.lines ?? (blameReady && !project.unblamedFiles ? 0 : null);
            const share = lines !== null && project.blamedLines ? lines / project.blamedLines : null;
            return (
              <tr key={person.id}>
                <td>
                  <button className="analytics-link" onClick={() => onPerson(person.id)}>
                    {person.name}
                  </button>
                  <small>{person.email}</small>
                </td>
                <td>{historyReady ? count(changes?.commits ?? 0, locale) : t('utils.display.noValue')}</td>
                <td>{historyReady ? count(changes?.merges ?? 0, locale) : t('utils.display.noValue')}</td>
                <td>{historyReady ? count(changes?.files ?? 0, locale) : t('utils.display.noValue')}</td>
                <td className="analytics-added">{historyReady ? `+${count(changes?.additions ?? 0, locale)}` : t('utils.display.noValue')}</td>
                <td className="analytics-deleted">{historyReady ? `−${count(changes?.deletions ?? 0, locale)}` : t('utils.display.noValue')}</td>
                <td>{lines === null ? t('utils.display.noValue') : count(lines, locale)}</td>
                <td>
                  {share === null ? (
                    t('utils.display.noValue')
                  ) : (
                    <>
                      <span className="analytics-share" aria-hidden="true">
                        <span style={{ width: percentWidth(share) }} />
                      </span>
                      {percent(share, locale)}
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </AnalyticsTable>
      ) : (
        <AnalyticsEmpty>{t('ui.analyticsContributors.noContributorsForThisSelection')}</AnalyticsEmpty>
      )}
      <p className="analytics-description analytics-contributors-coverage">
        {snapshot.sections.includes('project') && (
          <>
            {t('ui.analyticsContributors.lineCoverage', { blamed: count(project.blamedLines, locale), total: count(project.lines, locale) })}
            {project.lines > 0 && ` (${percent(project.blamedLines / project.lines, locale)})`}
            {project.unblamedFiles > 0 && (
              <> · {t('ui.analyticsContributors.unattributedFiles', { count: project.unblamedFiles, value: count(project.unblamedFiles, locale) })}</>
            )}
          </>
        )}
        {!blameReady && (
          <>
            {snapshot.sections.includes('project') && ' · '}
            {t('ui.analyticsContributors.lineAttributionIncompleteAvailableValuesAreShown')}
          </>
        )}
      </p>
    </section>
  );
}
