import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderOpen, HardDrive, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import type { BranchBackupOverview, BranchBackupRemoval, BranchBackupStatus } from '@/shared/ipc/branchRecovery';
import type { IpcResult } from '@/types/ipc';
import { branchBackupClient } from '@/services/branchRecoveryClient';
import { repoName } from '@/components/local-repositories/localRepositorySelectors';
import { SettingsDisclosure, SettingsSection, SettingsSwitch } from './SettingsSectionPrimitives';
import { formatStorageBytes } from './storageLabels';
import './branchBackupSettings.css';

export function BranchBackupSettings() {
  const { t } = useI18n();
  const showToast = useAppToast();
  const available = branchBackupClient.isAvailable();
  const [overview, setOverview] = useState<BranchBackupOverview | null>(null);
  const [action, setAction] = useState<string | null>(null);
  const [overviewError, setOverviewError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const generation = useRef(0);
  const reportedErrors = useRef(new Map<string, string>());

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    try {
      const result = await branchBackupClient.overview();
      if (current !== generation.current) return;
      if (!result.success) throw new Error(result.error);
      setOverview(result.data);
      setOverviewError('');
    } catch (failure) {
      if (current === generation.current) setOverviewError(errorMessage(failure));
    }
  }, []);

  useEffect(() => {
    if (!available || action) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      await refresh();
      if (!stopped) timer = setTimeout(() => void poll(), 5000);
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [action, available, refresh]);

  useEffect(() => {
    const errors = new Map<string, string>();
    if (overviewError) errors.set('overview', overviewError);
    if (overview?.directoryError) {
      const label = t('ui.branchBackupSettings.backupDestinationUnavailable');
      errors.set(`directory:${overview.directory}`, `${label} · ${overview.directoryError}`);
    }
    for (const repo of overview?.repositories ?? []) {
      if (repo.repoPath && repo.lastError && repo.lastError !== overview?.directoryError) {
        errors.set(`repository:${repo.repoPath}`, `${repoName(repo.repoPath)} · ${repo.lastError}`);
      }
    }
    const previous = reportedErrors.current;
    reportedErrors.current = errors;
    for (const [key, message] of errors) {
      if (previous.get(key) !== message) showToast(message, true);
    }
  }, [overview, overviewError, showToast, t]);

  const perform = async <T,>(key: string, task: () => Promise<IpcResult<T>>, accepted: (value: T) => void) => {
    if (action) return;
    generation.current++;
    setAction(key);
    setNotice('');
    try {
      const result = await task();
      if (!result.success) throw new Error(result.error);
      accepted(result.data);
    } catch (failure) {
      showToast(errorMessage(failure), true);
    } finally {
      setAction(null);
    }
  };

  const change = (task: () => Promise<IpcResult<BranchBackupOverview>>) => void perform('settings', task, setOverview);
  const backup = (repoPath: string) =>
    void perform(
      repoPath,
      () => branchBackupClient.backupNow(repoPath),
      (outcome) => {
        const messages = {
          created: t('ui.branchBackupSettings.backupCreatedAndVerified'),
          'up-to-date': t('ui.branchBackupSettings.theCurrentBranchTipsAreAlreadyBacked'),
          empty: t('ui.branchBackupSettings.thisRepositoryHasNoLocalBranchCommits'),
        };
        setNotice(messages[outcome]);
      },
    );
  const remove = (selection: BranchBackupRemoval) =>
    void perform(
      'remove',
      () => branchBackupClient.remove(selection),
      (count) => {
        if (count) setNotice(t('ui.branchBackupSettings.backupsDeleted', { count }));
      },
    );

  const registered = overview?.repositories.filter((repo) => repo.registered) ?? [];
  const selected = registered.filter((repo) => repo.automatic).length;
  const query = search.trim().toLocaleLowerCase();
  const visible = (overview?.repositories ?? []).filter((repo) => !query || (repo.repoPath ?? repo.repositoryKey ?? '').toLocaleLowerCase().includes(query));
  const busy = action !== null;

  return (
    <SettingsSection
      group="branch-backups"
      actions={
        available && (
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} disabled={busy} onClick={() => void refresh()}>
            {t('ui.common.refresh')}
          </Button>
        )
      }
    >
      {!available && <p>{t('ui.branchBackupSettings.repositoryBackupsAreAvailableInTheDesktop')}</p>}
      {available && !overview && !overviewError && <p role="status">{t('ui.branchBackupSettings.loadingBackups')}</p>}
      {notice && (
        <p className="backup-notice" role="status">
          {notice}
        </p>
      )}
      {action === 'remove' && <p role="status">{t('ui.branchBackupSettings.checkingSelectedBackups')}</p>}
      {overview && (
        <div className="backup-settings">
          <SettingsSwitch
            variant="main"
            label={t('ui.branchBackupSettings.enableAutomaticBackups')}
            description={t('ui.branchBackupSettings.checksSelectedRepositoriesEvery15MinutesAnd')}
            checked={overview.enabled}
            disabled={busy}
            onChange={(enabled) => change(() => branchBackupClient.enable(enabled))}
          />
          <div className="backup-destination">
            <div className="backup-destination-path">
              <span>
                <FolderOpen size={16} aria-hidden="true" /> {t('ui.branchBackupSettings.backupDestination')}
              </span>
              <code>{overview.directory}</code>
              {overview.directory === overview.defaultDirectory && <small>{t('ui.branchBackupSettings.defaultFolder')}</small>}
            </div>
            <div className="settings-inline-actions">
              <Button size="sm" disabled={busy} onClick={() => change(branchBackupClient.chooseDirectory)}>
                {t('ui.branchBackupSettings.chooseFolder')}
              </Button>
              {overview.directory !== overview.defaultDirectory && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => change(branchBackupClient.resetDirectory)}>
                  {t('ui.branchBackupSettings.useDefaultFolder')}
                </Button>
              )}
            </div>
          </div>
          {!overview.directoryError && (
            <div className="backup-total">
              <HardDrive size={16} aria-hidden="true" />
              <strong>{formatStorageBytes(overview.totalBytes)}</strong>
              <span>
                {versionCount(overview.versionCount, t)} {t('ui.branchBackupSettings.atThisDestination')}
              </span>
            </div>
          )}
          <div className="backup-list-tools">
            <TextField
              type="search"
              aria-label={t('ui.branchBackupSettings.filterRepositories')}
              placeholder={t('ui.branchBackupSettings.filterRepositories2')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <div className="settings-inline-actions">
              <Button size="sm" disabled={busy || selected === registered.length} onClick={() => change(() => branchBackupClient.select({ automatic: true }))}>
                {t('ui.branchBackupSettings.selectAll')}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy || selected === 0} onClick={() => change(() => branchBackupClient.select({ automatic: false }))}>
                {t('ui.branchBackupSettings.deselectAll')}
              </Button>
            </div>
            <span className="storage-hint">
              {t('ui.branchBackupSettings.selectedOfRegisteredCountSelectedForAutomaticBackup', { selected, registeredCount: registered.length })}
            </span>
          </div>
          {visible.length === 0 && (
            <p className="storage-hint">
              {query ? t('ui.branchBackupSettings.noMatchingRepositories') : t('ui.branchBackupSettings.addALocalRepositoryToBackIt')}
            </p>
          )}
          <ul className="backup-repositories">
            {visible.map((repo) => (
              <li key={repo.registered ? repo.repoPath! : repo.repositoryKey!}>
                <RepositoryBackupRow
                  repo={repo}
                  disabled={busy}
                  directoryAvailable={!overview.directoryError}
                  saving={action === repo.repoPath || repo.busy}
                  onAutomatic={(automatic) => {
                    if (repo.repoPath) change(() => branchBackupClient.select({ repoPath: repo.repoPath!, automatic }));
                  }}
                  onBackup={() => {
                    if (repo.repoPath) backup(repo.repoPath);
                  }}
                  onRemove={(versionId) => {
                    if (repo.repositoryKey) remove({ repositoryKey: repo.repositoryKey, versionId });
                  }}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
    </SettingsSection>
  );
}

function RepositoryBackupRow({
  repo,
  disabled,
  directoryAvailable,
  saving,
  onAutomatic,
  onBackup,
  onRemove,
}: {
  repo: BranchBackupStatus;
  disabled: boolean;
  directoryAvailable: boolean;
  saving: boolean;
  onAutomatic: (automatic: boolean) => void;
  onBackup: () => void;
  onRemove: (versionId?: string) => void;
}) {
  const { t, locale } = useI18n();
  const date = (value: number) => new Date(value).toLocaleString(locale);
  const name = repo.repoPath ? repoName(repo.repoPath) : t('ui.branchBackupSettings.unknownRepository');
  const count = repo.versions.length;
  const size = formatStorageBytes(repo.versions.reduce((sum, version) => sum + version.bytes, 0));
  return (
    <article className="backup-repository" aria-label={name}>
      <div className="backup-repository-header">
        <div className="backup-repository-path">
          <strong>{name}</strong>
          <code>{repo.repoPath ?? repo.repositoryKey}</code>
          {!repo.registered && <small>{t('ui.branchBackupSettings.backupsOfARepositoryThatIsNo')}</small>}
        </div>
        <div className="backup-repository-summary">
          {directoryAvailable && (
            <strong>
              {versionCount(count, t)} · {size}
            </strong>
          )}
          {repo.verifiedAt && (
            <small>
              {t('ui.branchBackupSettings.lastVerified')} · {date(repo.verifiedAt)}
            </small>
          )}
        </div>
      </div>
      {repo.registered && (
        <div className="backup-repository-controls">
          <SettingsSwitch
            variant="main"
            compact
            label={t('ui.branchBackupSettings.backUpAutomatically')}
            checked={repo.automatic}
            disabled={disabled}
            onChange={onAutomatic}
          />
          <Button size="sm" disabled={disabled || !directoryAvailable || saving} onClick={onBackup}>
            {saving ? t('ui.branchBackupSettings.backingUp') : t('ui.branchBackupSettings.backUpNow')}
          </Button>
        </div>
      )}
      {count > 0 && (
        <SettingsDisclosure title={t('ui.branchBackupSettings.backupVersions')}>
          <ul className="backup-versions">
            {repo.versions.map((version, index) => (
              <li key={version.id}>
                <span>
                  <time dateTime={new Date(version.verifiedAt).toISOString()}>{date(version.verifiedAt)}</time>
                  {index === 0 && <small> · {t('ui.branchBackupSettings.newest')}</small>}
                </span>
                <span>{formatStorageBytes(version.bytes)}</span>
                <Button size="xs" variant="ghost" disabled={disabled || saving} onClick={() => onRemove(version.id)}>
                  {t('ui.branchBackupSettings.delete')}
                </Button>
              </li>
            ))}
          </ul>
          {count > 1 && (
            <Button size="sm" disabled={disabled || saving} onClick={() => onRemove()}>
              {t('ui.branchBackupSettings.keepNewestVersionOnly')}
            </Button>
          )}
        </SettingsDisclosure>
      )}
    </article>
  );
}

const versionCount = (count: number, t: CatalogTranslateFn) => t('ui.branchBackupSettings.versionCount', { count });
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));
