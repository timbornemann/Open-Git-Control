import React from 'react';
import { useI18n } from '@/i18n';
import { isNullGitObjectId } from '@/utils/gitObjectId';
import type { GitFileBlameLineDto } from '@/types/git';
import './fileDetailsPanels.css';

type BlamePanelProps = {
  lines: GitFileBlameLineDto[];
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  intro?: string;
  variant?: 'compact' | 'detailed';
  formatBlameDate?: (authorTime: string) => string;
  onLoadMore: () => void;
  onSelectCommit?: (hash: string) => void;
};

export const BlamePanel: React.FC<BlamePanelProps> = ({
  lines,
  loading,
  error,
  hasMore,
  intro,
  variant = 'compact',
  formatBlameDate,
  onLoadMore,
  onSelectCommit,
}) => {
  const { t } = useI18n();
  const isDetailed = variant === 'detailed';

  return (
    <div className={`file-blame-panel${isDetailed ? ' file-blame-panel--detailed' : ''}`}>
      {intro && <p className="file-detail-panel__intro">{intro}</p>}
      {loading && lines.length === 0 && (
        <p className="file-detail-panel__state" role="status">
          {t('generated.components.commitdetails.loading_blame_9947698c')}
        </p>
      )}
      {error && (
        <p className="file-detail-panel__state file-detail-panel__state--error" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && lines.length === 0 && (
        <p className="file-detail-panel__state">{t('generated.components.commitdetails.no_blame_data_found_e996f81f')}</p>
      )}
      {lines.length > 0 && (
        <div className="file-blame-panel__frame">
          <div className="file-blame-panel__lines">
            {lines.map((line) => {
              const uncommitted = isNullGitObjectId(line.commitHash);
              const label = uncommitted ? t('ui.blamePanel.notCommittedYet') : line.abbrevHash;
              const tooltip = uncommitted ? label : `${line.author} - ${line.summary}`;
              return (
                <div
                  key={`${line.lineNumber}-${line.commitHash}`}
                  className="file-blame-line"
                  data-blame-line={line.lineNumber}
                  data-blame-hash={line.commitHash}
                  title={isDetailed ? tooltip : undefined}
                >
                  <span className="file-blame-line__number" aria-label={t('ui.blamePanel.lineLineNumber', { lineNumber: line.lineNumber })}>
                    {line.lineNumber}
                  </span>
                  <span className="file-blame-line__metadata">
                    <button
                      type="button"
                      className="file-blame-line__commit"
                      onClick={() => {
                        if (!uncommitted) onSelectCommit?.(line.commitHash);
                      }}
                      disabled={!onSelectCommit || uncommitted}
                      title={uncommitted ? label : t('ui.blamePanel.openCommitAbbrevHash', { abbrevHash: line.abbrevHash })}
                      aria-label={uncommitted ? label : t('ui.blamePanel.openCommitAbbrevHash', { abbrevHash: line.abbrevHash })}
                    >
                      {label}
                    </button>
                    {isDetailed && (
                      <>
                        <span className="file-blame-line__author">{uncommitted ? label : line.author || t('utils.display.shortNoValue')}</span>
                        {!uncommitted && <span className="file-blame-line__date">{formatBlameDate?.(line.authorTime) || t('utils.display.shortNoValue')}</span>}
                      </>
                    )}
                  </span>
                  <code className="file-blame-line__content">{line.content || ' '}</code>
                </div>
              );
            })}
          </div>
          {hasMore && (
            <button type="button" className="staging-tool-btn file-blame-panel__more" onClick={() => void onLoadMore()} disabled={loading}>
              {t('generated.components.commitdetails.load_500_more_lines_16c0eb75')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
