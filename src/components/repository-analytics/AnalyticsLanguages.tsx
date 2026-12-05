import { useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, percent, percentWidth } from './AnalyticsCharts';
import { AnalyticsSkeleton } from './AnalyticsSkeleton';
import './analyticsLanguages.css';
import { groupAnalyticsLanguages } from './analyticsLanguageGroups';
import { useAnalyticsSize } from './useAnalyticsSize';

const languageColors: Record<string, string> = {
  TypeScript: 'var(--accent-secondary)',
  JavaScript: 'var(--status-warning)',
  CSS: 'var(--accent-primary)',
  HTML: 'var(--accent-hover)',
  JSON: 'var(--accent-complement)',
  Markdown: 'var(--status-merged)',
  YAML: 'var(--status-success)',
};
const colorFor = (language: string) => languageColors[language] ?? 'var(--status-untracked)';
type LanguageEntry = { language: string; key: string; files: number; lines: number | null; share: number | null; color: string; members?: string[] };

export function AnalyticsLanguages({ snapshot, compact = false }: { snapshot: Pick<RepositoryAnalyticsSnapshot, 'project' | 'sections'>; compact?: boolean }) {
  const { t, locale } = useI18n();
  const [showAll, setShowAll] = useState(false);
  const { ref, width, height } = useAnalyticsSize(430, 250);
  const project = snapshot.project;
  const ready = snapshot.sections.includes('project');
  const fileTypeLabel = (name: string) => {
    if (name === 'Lockfile') return t('ui.analyticsLanguages.lockfile');
    if (name === 'Text') return t('ui.analyticsLanguages.text');
    return name;
  };
  const languages = groupAnalyticsLanguages(project.languages, project.lines, t('ui.analyticsLanguages.other')).map((language) => ({
    ...language,
    language: language.members ? language.language : fileTypeLabel(language.language),
    members: language.members?.map(fileTypeLabel),
    key: language.members ? 'text:other' : `text:${language.language}`,
    share: project.lines ? language.lines / project.lines : 0,
    color: colorFor(language.language),
  }));
  const fileKinds = [
    ['binary', t('ui.analyticsLanguages.binaryFiles'), project.binaryFiles],
    ['lfs', 'LFS', project.lfsFiles],
    ['symlinks', t('ui.analyticsLanguages.symlinks'), project.symlinks],
    ['submodules', t('ui.analyticsLanguages.submodules'), project.submodules],
  ] as const;
  const files: LanguageEntry[] = fileKinds
    .filter(([, , count]) => count > 0)
    .map(([key, language, count]) => ({ key: `files:${key}`, language, files: count, lines: null, share: null, color: 'var(--text-secondary)' }));
  const rows: LanguageEntry[] = ready ? [...languages, ...files] : [];
  const shareLabel = (share: number) => (share > 0 && share < 0.001 ? `<${percent(0.001, locale)}` : percent(share, locale));
  const columns = compact && width >= 280 && height < rows.length * 51 ? 2 : 1;
  const fitsAll = !compact || Math.ceil(rows.length / columns) * 51 <= height;
  const capacity = fitsAll ? rows.length : Math.max(0, Math.floor((height - 28) / 51)) * columns;
  const limited = rows.length > capacity;
  const other = rows.find((row) => row.members);
  const reserved = [...(other ? [other] : []), ...files.slice(0, 1)].slice(0, capacity);
  const visible = limited ? [...rows.filter((row) => !reserved.includes(row)).slice(0, capacity - reserved.length), ...reserved] : rows;
  const languageList = (items: typeof rows, displayColumns = columns) => (
    <ul
      className={`analytics-language-list${compact && displayColumns === 2 ? ' analytics-language-list--columns' : ''}`}
      aria-label={t('ui.analyticsLanguages.languagesFileTypes')}
    >
      {items.map((row) => (
        <li
          key={row.key}
          className={`analytics-language-item${row.lines === null ? ' analytics-language-item--files' : ''}`}
          title={row.members?.join(' · ')}
          style={{ '--analytics-language-color': row.color } as CSSProperties}
        >
          <div className="analytics-language-info">
            <span className="analytics-language-name">
              <span className="analytics-language-swatch" aria-hidden="true" />
              {row.language}
            </span>
            {row.lines !== null && (
              <span className="analytics-language-details">
                {t('ui.counts.files', { count: row.files, value: row.files.toLocaleString(locale) })} ·{' '}
                {t('ui.counts.lines', { count: row.lines, value: row.lines.toLocaleString(locale) })}
              </span>
            )}
          </div>
          {row.share !== null ? (
            <>
              <span className="analytics-language-bar" aria-hidden="true">
                <span style={{ width: percentWidth(row.share) }} />
              </span>
              <span className="analytics-language-percent">{shareLabel(row.share)}</span>
            </>
          ) : (
            <span className="analytics-language-count">{t('ui.counts.files', { count: row.files, value: row.files.toLocaleString(locale) })}</span>
          )}
        </li>
      ))}
    </ul>
  );
  return (
    <section className={`analytics-section analytics-languages${compact ? ' analytics-languages--compact' : ''}`}>
      <h3>{t('ui.analyticsLanguages.languagesFileTypes')}</h3>
      <p className="analytics-description" title={t('ui.analyticsLanguages.shareOfCommittedTextLinesInThe')}>
        {compact ? t('ui.analyticsLanguages.shareOfCommittedTextLines') : t('ui.analyticsLanguages.shareOfCommittedTextLinesInThe')}
      </p>
      {ready && !!project.lines && (
        <div className="analytics-language-distribution" aria-hidden="true">
          {languages.map((row) => (
            <span key={row.key} style={{ width: percentWidth(row.share), background: row.color }} title={`${row.language} · ${shareLabel(row.share)}`} />
          ))}
        </div>
      )}
      <div ref={ref} className="analytics-language-body">
        {ready ? languageList(visible) : <AnalyticsSkeleton layout="rows" label={t('ui.analyticsLanguages.languagesAndFileTypesAreStillBeing')} />}
        {limited && (
          <Button size="xs" variant="ghost" onClick={() => setShowAll(true)}>
            {t('ui.analyticsLanguages.showTypeCount', { count: rows.length })}
          </Button>
        )}
      </div>
      {ready && !rows.length && <AnalyticsEmpty>{t('ui.analyticsLanguages.noFilesInTheSelectedProjectTree')}</AnalyticsEmpty>}
      <DialogFrame open={showAll} title={t('ui.analyticsLanguages.languagesFileTypes')} onClose={() => setShowAll(false)} cancelLabel={t('ui.common.close')}>
        <div className="analytics-languages-expanded">{languageList(rows, 1)}</div>
      </DialogFrame>
    </section>
  );
}
