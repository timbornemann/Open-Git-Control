import { useSourceText } from '@/hooks/useSourceText';
import { useI18n } from '@/i18n';
import React, { useEffect, useState } from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { gitClient } from '@/services/gitClient';
import type { WorkingDirectoryFileInfoDto } from '@/shared/ipc/contracts/git';
import type { GitFileHistoryEntryDto } from '@/types/git';
import '@/styles/working-directory-tree.css';

type Props = {
  repoPath: string;
  path: string;
  onClose: () => void;
};

const formatBytes = (bytes: number, locale: string, uiText: (text: string, ...values: unknown[]) => string): string => {
  if (bytes < 1024) return uiText('{0} bytes', bytes.toLocaleString(locale));
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);
  return `${value.toLocaleString(locale, { maximumFractionDigits: 1 })} ${units[unitIndex]}`;
};

const formatDate = (value: string, locale: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
};

const getGitStatusLabel = (info: WorkingDirectoryFileInfoDto['git']): string => {
  if (info.ignored) return 'Ignored';
  if (!info.tracked) return 'Untracked';
  if (info.conflicted) return 'Conflicted';
  if (info.staged && info.modified) return 'Staged and modified';
  if (info.staged) return 'Staged';
  if (info.modified) return 'Modified';
  return 'Tracked and clean';
};

const CommitSummary: React.FC<{ label: string; commit: GitFileHistoryEntryDto }> = ({ label, commit }) => {
  const uiText = useSourceText();
  const { locale } = useI18n();
  return (
    <div className="working-file-info__commit">
      <span className="working-file-info__commit-label">{label}</span>
      <strong title={commit.hash}>{commit.abbrevHash}</strong>
      <span>{commit.subject || uiText('(no commit message)')}</span>
      <small>
        {commit.author} · {formatDate(commit.date, locale)}
      </small>
    </div>
  );
};

export const WorkingDirectoryFileInfoDialog: React.FC<Props> = ({ repoPath, path, onClose }) => {
  const uiText = useSourceText();
  const { locale } = useI18n();
  const [info, setInfo] = useState<WorkingDirectoryFileInfoDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setInfo(null);
    setError(null);
    setLoading(true);
    void gitClient
      .getWorkingDirectoryFileInfo(path, repoPath)
      .then((result) => {
        if (!active) return;
        if (result.success && result.data) {
          setInfo(result.data);
          return;
        }
        setError(result.error || uiText('Could not load file information.'));
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : uiText('Could not load file information.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, repoPath, uiText]);

  return (
    <DialogFrame open={true} title={uiText('File information')} onClose={onClose} cancelLabel={uiText('Close')}>
      {loading && <p className="working-file-info__loading">{uiText('Loading file information…')}</p>}
      {error && <p className="working-file-info__error">{error}</p>}
      {info && (
        <>
          <section className="working-file-info__section" aria-labelledby="working-file-info-file">
            <h4 id="working-file-info-file">{uiText('File')}</h4>
            <dl className="working-file-info__list">
              <dt>{uiText('Path')}</dt>
              <dd>{info.path}</dd>
              <dt>{uiText('Type')}</dt>
              <dd>{info.extension ? uiText('.{0} file', info.extension) : uiText('File without extension')}</dd>
              <dt>{uiText('Size')}</dt>
              <dd>{formatBytes(info.bytes, locale, uiText)}</dd>
              <dt>{uiText('Created')}</dt>
              <dd>{formatDate(info.createdAt, locale)}</dd>
              <dt>{uiText('Modified')}</dt>
              <dd>{formatDate(info.modifiedAt, locale)}</dd>
              <dt>{uiText('Last accessed')}</dt>
              <dd>{formatDate(info.accessedAt, locale)}</dd>
              <dt>{uiText('Writable')}</dt>
              <dd>{info.readOnly ? uiText('No') : uiText('Yes')}</dd>
            </dl>
            {info.hashes && (
              <dl className="working-file-info__list">
                <dt>SHA-256</dt>
                <dd>{info.hashes.sha256}</dd>
                <dt>SHA-1</dt>
                <dd>{info.hashes.sha1}</dd>
                <dt>MD5</dt>
                <dd>{info.hashes.md5}</dd>
              </dl>
            )}
            {info.hashError && (
              <p className="working-file-info__error">
                {uiText('Hashes could not be calculated:')} {info.hashError}
              </p>
            )}
          </section>

          <section className="working-file-info__section" aria-labelledby="working-file-info-git">
            <h4 id="working-file-info-git">Git</h4>
            <dl className="working-file-info__list">
              <dt>{uiText('Status')}</dt>
              <dd>{uiText(getGitStatusLabel(info.git))}</dd>
              <dt>{uiText('Changes in history')}</dt>
              <dd>{info.git.historyCount.toLocaleString(locale)}</dd>
            </dl>
            {info.git.firstCommit ? (
              <CommitSummary label={uiText('First added to Git')} commit={info.git.firstCommit} />
            ) : (
              <p className="working-file-info__empty">{uiText('No Git history is available for this file.')}</p>
            )}
            {info.git.latestCommit && <CommitSummary label={uiText('Latest change')} commit={info.git.latestCommit} />}
            {info.git.error && (
              <p className="working-file-info__error">
                {uiText('Git information could not be fully loaded:')} {info.git.error}
              </p>
            )}
          </section>
        </>
      )}
    </DialogFrame>
  );
};
