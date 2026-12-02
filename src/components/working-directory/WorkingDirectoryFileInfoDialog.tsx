import { useI18n, type CatalogTranslateFn } from '@/i18n';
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

const formatBytes = (bytes: number, locale: string, t: CatalogTranslateFn): string => {
  if (bytes < 1024) return t('ui.workingDirectoryFileInfoDialog.byteSize', { count: bytes, value: bytes.toLocaleString(locale) });
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIndex = -1;
  do {
    value /= 1024;
    unitIndex += 1;
  } while (value >= 1024 && unitIndex < units.length - 1);
  return t('native.byteSize.' + units[unitIndex], { value: value.toLocaleString(locale, { maximumFractionDigits: 1 }) });
};

const formatDate = (value: string, locale: string): string => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
};

const getGitStatusLabel = (info: WorkingDirectoryFileInfoDto['git'], t: CatalogTranslateFn): string => {
  if (info.ignored) return t('ui.workingDirectoryFileInfoDialog.ignored');
  if (!info.tracked) return t('ui.workingDirectoryFileInfoDialog.untracked');
  if (info.conflicted) return t('ui.workingDirectoryFileInfoDialog.conflicted');
  if (info.staged && info.modified) return t('ui.workingDirectoryFileInfoDialog.stagedAndModified');
  if (info.staged) return t('ui.workingDirectoryFileInfoDialog.staged');
  if (info.modified) return t('ui.workingDirectoryFileInfoDialog.modified');
  return t('ui.workingDirectoryFileInfoDialog.trackedAndClean');
};

const CommitSummary: React.FC<{ label: string; commit: GitFileHistoryEntryDto }> = ({ label, commit }) => {
  const { t, locale } = useI18n();
  return (
    <div className="working-file-info__commit">
      <span className="working-file-info__commit-label">{label}</span>
      <strong title={commit.hash}>{commit.abbrevHash}</strong>
      <span>{commit.subject || t('ui.workingDirectoryFileInfoDialog.noCommitMessage')}</span>
      <small>
        {commit.author} · {formatDate(commit.date, locale)}
      </small>
    </div>
  );
};

export const WorkingDirectoryFileInfoDialog: React.FC<Props> = ({ repoPath, path, onClose }) => {
  const { t, locale } = useI18n();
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
        setError(result.error || t('ui.workingDirectoryFileInfoDialog.couldNotLoadFileInformation'));
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : t('ui.workingDirectoryFileInfoDialog.couldNotLoadFileInformation'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, repoPath, t]);

  return (
    <DialogFrame
      open={true}
      title={t('ui.workingDirectoryFileInfoDialog.fileInformation')}
      onClose={onClose}
      cancelLabel={t('ui.workingDirectoryFileInfoDialog.close')}
    >
      {loading && <p className="working-file-info__loading">{t('ui.workingDirectoryFileInfoDialog.loadingFileInformation')}</p>}
      {error && <p className="working-file-info__error">{error}</p>}
      {info && (
        <>
          <section className="working-file-info__section" aria-labelledby="working-file-info-file">
            <h4 id="working-file-info-file">{t('ui.workingDirectoryFileInfoDialog.file')}</h4>
            <dl className="working-file-info__list">
              <dt>{t('ui.workingDirectoryFileInfoDialog.path')}</dt>
              <dd>{info.path}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.type')}</dt>
              <dd>
                {info.extension
                  ? t('ui.workingDirectoryFileInfoDialog.extensionFile', { extension: info.extension })
                  : t('ui.workingDirectoryFileInfoDialog.fileWithoutExtension')}
              </dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.size')}</dt>
              <dd>{formatBytes(info.bytes, locale, t)}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.created')}</dt>
              <dd>{formatDate(info.createdAt, locale)}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.modified')}</dt>
              <dd>{formatDate(info.modifiedAt, locale)}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.lastAccessed')}</dt>
              <dd>{formatDate(info.accessedAt, locale)}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.writable')}</dt>
              <dd>{info.readOnly ? t('ui.workingDirectoryFileInfoDialog.no') : t('ui.workingDirectoryFileInfoDialog.yes')}</dd>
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
              <p className="working-file-info__error">{t('ui.workingDirectoryFileInfoDialog.hashFailure', { error: info.hashError ?? '' })}</p>
            )}
          </section>

          <section className="working-file-info__section" aria-labelledby="working-file-info-git">
            <h4 id="working-file-info-git">Git</h4>
            <dl className="working-file-info__list">
              <dt>{t('ui.workingDirectoryFileInfoDialog.status')}</dt>
              <dd>{getGitStatusLabel(info.git, t)}</dd>
              <dt>{t('ui.workingDirectoryFileInfoDialog.changesInHistory')}</dt>
              <dd>{info.git.historyCount.toLocaleString(locale)}</dd>
            </dl>
            {info.git.firstCommit ? (
              <CommitSummary label={t('ui.workingDirectoryFileInfoDialog.firstAddedToGit')} commit={info.git.firstCommit} />
            ) : (
              <p className="working-file-info__empty">{t('ui.workingDirectoryFileInfoDialog.noGitHistoryIsAvailableForThis')}</p>
            )}
            {info.git.latestCommit && <CommitSummary label={t('ui.workingDirectoryFileInfoDialog.latestChange')} commit={info.git.latestCommit} />}
            {info.git.error && (
              <p className="working-file-info__error">{t('ui.workingDirectoryFileInfoDialog.gitInfoFailure', { error: info.git.error ?? '' })}</p>
            )}
          </section>
        </>
      )}
    </DialogFrame>
  );
};
