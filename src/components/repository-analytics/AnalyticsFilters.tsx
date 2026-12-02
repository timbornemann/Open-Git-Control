import { useCallback, useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button, TextField } from '@/components/ui';
import { useI18n } from '@/i18n';
import { DEFAULT_ANALYTICS_FILTERS, type AnalyticsFilters } from '@/shared/ipc/repositoryAnalytics';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { changeAnalyticsFilters, useAnalyticsFilters, useAnalyticsWorkspace } from './analyticsWorkspaceState';
import './analyticsControls.css';

export function RepositoryAnalyticsFilters({ repoPath }: { repoPath: string }) {
  const { t } = useI18n();
  const filters = useAnalyticsFilters(repoPath);
  const snapshot = useAnalyticsWorkspace((state) => state.snapshots[normalizeRepoPathKey(repoPath)]);
  const onChange = useCallback((value: AnalyticsFilters) => changeAnalyticsFilters(repoPath, value), [repoPath]);
  const [path, setPath] = useState(filters.path);
  const [revision, setRevision] = useState(filters.revision);
  useEffect(() => setPath(filters.path), [filters.path]);
  useEffect(() => setRevision(filters.revision), [filters.revision]);
  useEffect(() => {
    if (path === filters.path) return;
    const timer = setTimeout(() => onChange({ ...filters, path }), 400);
    return () => clearTimeout(timer);
  }, [path, filters, onChange]);
  const revisions = [...new Set([...(snapshot?.refs.map((ref) => ref.name) ?? []), ...(snapshot?.tags.map((tag) => tag.name) ?? [])])];
  const update = (field: keyof AnalyticsFilters, value: string) => onChange({ ...filters, [field]: value });
  return (
    <section className="analytics-filters" aria-label={t('ui.analyticsFilters.analysisFilters')}>
      <div className="analytics-filters-heading">
        <h3>{t('ui.analyticsFilters.filters')}</h3>
        <Button
          size="xs"
          variant="ghost"
          icon={<RotateCcw size={12} />}
          aria-label={t('ui.analyticsFilters.resetFilters')}
          onClick={() => {
            setPath('');
            setRevision(DEFAULT_ANALYTICS_FILTERS.revision);
            onChange({ ...DEFAULT_ANALYTICS_FILTERS });
          }}
        >
          {t('ui.analyticsFilters.reset')}
        </Button>
      </div>
      <div className="analytics-filter-panel">
        <label>
          {t('ui.analyticsFilters.historyScope')}
          <select className="ui-field" value={filters.scope} onChange={(event) => update('scope', event.target.value)}>
            <option value="all">{t('ui.analyticsFilters.allBranches')}</option>
            <option value="HEAD">HEAD</option>
            {!['all', 'HEAD'].includes(filters.scope) && !snapshot?.refs.some((ref) => ref.name === filters.scope) && (
              <option value={filters.scope}>
                {filters.scope} ({t('ui.analyticsFilters.unavailable')})
              </option>
            )}
            {snapshot?.refs.map((ref) => (
              <option key={ref.name} value={ref.name}>
                {ref.name.replace(/^refs\/(heads|remotes)\//, '')}
              </option>
            ))}
          </select>
        </label>
        <div className="analytics-filter-dates">
          <label>
            {t('ui.analyticsFilters.from')}
            <TextField type="date" value={filters.since} max={filters.until || undefined} onChange={(event) => update('since', event.target.value)} />
          </label>
          <label>
            {t('ui.analyticsFilters.until')}
            <TextField type="date" value={filters.until} min={filters.since || undefined} onChange={(event) => update('until', event.target.value)} />
          </label>
        </div>
        <label>
          {t('ui.analyticsFilters.person')}
          <select className="ui-field" value={filters.author} onChange={(event) => update('author', event.target.value)}>
            <option value="">{t('ui.analyticsFilters.allPeople')}</option>
            {filters.author && !snapshot?.authors.some((author) => author.id === filters.author) && (
              <option value={filters.author}>{t('ui.analyticsFilters.selectedPerson')}</option>
            )}
            {snapshot?.authors.map((author) => (
              <option key={author.id} value={author.id}>
                {author.name} · {author.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('ui.analyticsFilters.path')}
          <TextField value={path} placeholder={t('ui.analyticsFilters.allFiles')} onChange={(event) => setPath(event.target.value)} />
        </label>
        <label>
          {t('ui.analyticsFilters.periods')}
          <select className="ui-field" value={filters.aggregation} onChange={(event) => update('aggregation', event.target.value)}>
            {[
              ['auto', t('ui.analyticsFilters.automatic')],
              ['day', t('ui.analyticsFilters.days')],
              ['week', t('ui.analyticsFilters.weeks')],
              ['month', t('ui.analyticsFilters.months')],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="analytics-project-filter" title={t('ui.analyticsFilters.filesTextLinesAndBlameComeFrom')}>
          {t('ui.analyticsFilters.projectTree')}
          <TextField
            list="analytics-revisions"
            value={revision}
            onBlur={(event) => {
              const value = event.target.value.trim() || 'HEAD';
              setRevision(value);
              if (value !== filters.revision) update('revision', value);
            }}
            onChange={(event) => setRevision(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
        </label>
      </div>
      <datalist id="analytics-revisions">
        {revisions.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
    </section>
  );
}
