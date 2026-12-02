import { Archive, GitBranch, GitCommitHorizontal, GitMerge, History, Search, X } from 'lucide-react';
import { Button, TextField } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatDate, formatTime } from '@/utils/dateTime';
import {
  formatRecoveryDate,
  getRecoveryActionLabel,
  getRecoveryEntryKind,
  getRecoveryLoadViewState,
  getRecoveryDescription,
  type RecoveryEntryFilter,
} from './recoveryCenterUtils';
import type { RecoveryCenterState } from './useRecoveryCenter';
import { RecoveryNotice } from './RecoveryNotice';

export function RecoveryHistory({ state }: { state: RecoveryCenterState }) {
  const { locale, t } = useI18n();
  const { entries, filtered, selectedKey, setSelectedKey, filter, setFilter, source, setSource, isLoading, loadIssue, isBusy, loadReflog } = state;
  const { isInitialLoading, showLoadError, noResults } = getRecoveryLoadViewState(isLoading, entries.length, Boolean(loadIssue), filtered.length);
  const hasBackups = entries.some((entry) => getRecoveryEntryKind(entry) === 'backup');
  const clearFilter = () => {
    setFilter('');
    setSource('all');
  };
  return (
    <aside className="recovery-center__history" aria-labelledby="recovery-history-title">
      <div className="recovery-center__history-toolbar">
        <div className="recovery-center__section-heading">
          <h2 id="recovery-history-title">
            <span className="recovery-center__step">1</span>
            {t('ui.recoveryHistory.chooseARestorePoint')}
          </h2>
          <span>{t('ui.recoveryHistory.filteredCountEntries', { filteredCount: filtered.length })}</span>
        </div>
        <div className="recovery-center__search">
          <Search size={14} aria-hidden="true" />
          <TextField
            data-tutorial="recovery-search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            disabled={isBusy}
            aria-label={t('ui.recoveryHistory.searchRecoveryPoints')}
            placeholder={t('ui.recoveryHistory.searchMessageCommitOrDate')}
          />
          {filter && (
            <button
              data-tutorial="recovery-clear-search"
              className="recovery-center__clear-search"
              onClick={() => setFilter('')}
              disabled={isBusy}
              aria-label={t('ui.recoveryHistory.clearSearch')}
            >
              <X size={13} />
            </button>
          )}
        </div>
        {hasBackups && (
          <select
            data-tutorial="recovery-source"
            className="ui-field"
            aria-label={t('ui.recoveryHistory.recoveryPointSource')}
            value={source}
            disabled={isBusy}
            onChange={(event) => setSource(event.target.value as RecoveryEntryFilter)}
          >
            <option value="all">{t('ui.recoveryHistory.allRecoveryPoints')}</option>
            <option value="history">{t('ui.recoveryHistory.localGitHistory')}</option>
            <option value="backup">{t('ui.recoveryHistory.backupsBeforeMessageEdits')}</option>
          </select>
        )}
      </div>
      <div
        className="recovery-center__history-list"
        data-tutorial="recovery-list"
        data-entry-count={filtered.length}
        aria-busy={isLoading}
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || !(event.target instanceof HTMLButtonElement)) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.recovery-center__history-item:not(:disabled)'));
          const current = buttons.indexOf(event.target);
          if (current < 0) return;
          event.preventDefault();
          const index =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : Math.max(0, Math.min(buttons.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1)));
          buttons[index]?.focus();
          buttons[index]?.click();
        }}
      >
        {isInitialLoading ? (
          <div className="recovery-center__loading" aria-label={t('ui.recoveryHistory.loadingRecoveryPoints')}>
            {Array.from({ length: 5 }, (_, index) => (
              <div key={index} className="recovery-center__skeleton">
                <span />
                <span />
                <span />
              </div>
            ))}
          </div>
        ) : showLoadError ? (
          <RecoveryNotice issue={loadIssue} onRetry={() => void loadReflog()} busy={isLoading || isBusy} />
        ) : noResults ? (
          <div className="recovery-center__empty">
            <History size={24} aria-hidden="true" />
            <strong>{entries.length ? t('ui.recoveryHistory.noMatchingEntries') : t('ui.recoveryHistory.noRestorePointsYet')}</strong>
            <p>{entries.length ? t('ui.recoveryHistory.tryAnotherSearchOrShowAllEntries') : t('ui.recoveryHistory.earlierStatesAppearHereAfterCommitsAnd')}</p>
            {(filter || source !== 'all') && (
              <Button data-tutorial="recovery-show-all" size="sm" onClick={clearFilter}>
                {t('ui.recoveryHistory.showAllEntries')}
              </Button>
            )}
          </div>
        ) : (
          filtered.map((entry, index) => {
            const key = entry.id;
            const kind = getRecoveryEntryKind(entry);
            const label = getRecoveryActionLabel(entry, t);
            const description = getRecoveryDescription(entry, t);
            const day = formatDate(entry.date, locale, { day: 'numeric', month: 'long', year: 'numeric' });
            const previousDay = index ? formatDate(filtered[index - 1].date, locale, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
            const Icon =
              kind === 'backup' ? Archive : kind === 'commit' ? GitCommitHorizontal : kind === 'merge' ? GitMerge : kind === 'checkout' ? GitBranch : History;
            return (
              <div key={key}>
                {day !== previousDay && <div className="recovery-center__history-day">{day}</div>}
                <button
                  data-recovery-hash={entry.hash}
                  data-recovery-kind={kind}
                  data-recovery-selector={entry.selector}
                  className={`recovery-center__history-item${key === selectedKey ? ' is-selected' : ''}`}
                  disabled={isBusy}
                  aria-pressed={key === selectedKey}
                  onClick={() => setSelectedKey(key)}
                >
                  <span className="recovery-center__history-type">
                    <Icon size={13} aria-hidden="true" />
                    <span>{label}</span>
                    <time dateTime={entry.date} title={formatRecoveryDate(entry.date, locale)}>
                      {formatTime(entry.date, locale, { hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </span>
                  <span className="recovery-center__history-subject" title={description}>
                    {description}
                  </span>
                  <code>{entry.abbrevHash}</code>
                </button>
              </div>
            );
          })
        )}
      </div>
      <p className="recovery-center__history-footnote">{t('ui.recoveryHistory.locallyRecordedHistoryNewestFirst')}</p>
    </aside>
  );
}
