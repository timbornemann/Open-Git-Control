import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import { storageClient } from '@/services/storageClient';
import type { CompletedRecoveryBackup, MaintenanceRequest, StorageOverview } from '@/shared/ipc/storageMaintenance';
import { SettingsDisclosure, SettingsSection, SettingsSwitch, type SettingsSectionProps } from './SettingsSectionPrimitives';
import { formatStorageBytes, storageCategoryLabel, storageReasonLabel } from './storageLabels';
import { requestSettingsDestination } from '@/app/state/settingsNavigationStore';
import { branchBackupClient } from '@/services/branchRecoveryClient';
import './settingsStorage.css';

export function SettingsStorageSection({ settings, onUpdateSettings, variant }: SettingsSectionProps) {
  const { t, locale } = useI18n();
  const [overview, setOverview] = useState<StorageOverview | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [backups, setBackups] = useState<CompletedRecoveryBackup[] | null>(null),
    [chosen, setChosen] = useState<Set<string>>(new Set());
  const available = storageClient.isAvailable();
  const receive = useCallback((next: StorageOverview) => setOverview((prior) => (!prior || next.checkedAt >= prior.checkedAt ? next : prior)), []);
  const perform = useCallback(
    async (request?: MaintenanceRequest) => {
      setBusy(true);
      setError('');
      try {
        const result = await (request ? storageClient.run(request) : storageClient.inspect());
        if (!result.success) throw new Error(result.error);
        receive(result.data);
      } catch (failure) {
        setError(String(failure instanceof Error ? failure.message : failure));
      } finally {
        setBusy(false);
      }
    },
    [receive],
  );
  useEffect(() => {
    if (!available) return;
    const unsubscribe = storageClient.subscribe(receive);
    void perform();
    return unsubscribe;
  }, [available, perform, receive]);
  const loadRecovery = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await storageClient.recovery();
      if (!result.success) throw new Error(result.error);
      setBackups(result.data);
      setChosen(new Set());
    } catch (failure) {
      setError(String(failure instanceof Error ? failure.message : failure));
    } finally {
      setBusy(false);
    }
  };
  const recoveryRepos = [...new Set(backups?.map((entry) => entry.repoPath))];
  return (
    <SettingsSection group="storage" variant={variant}>
      <SettingsSwitch
        variant={variant}
        checked={settings.automaticMaintenanceEnabled !== false}
        label={t('ui.settingsStorageSection.automaticDataMaintenance')}
        description={t('ui.settingsStorageSection.firstCheckAfter30SecondsThenEvery')}
        onChange={(enabled) => {
          void onUpdateSettings({ automaticMaintenanceEnabled: enabled }).catch((failure) => setError(String(failure)));
        }}
      />
      <p className="storage-hint">{t('ui.settingsStorageSection.repositoryFilesPlanningSettingsLoginsAndRecovery')}</p>
      <div className="settings-inline-actions">
        <Button disabled={!available || busy} onClick={() => void perform()}>
          {t('ui.settingsStorageSection.checkNow')}
        </Button>
        <Button disabled={!available || busy || Boolean(overview?.blockedReason)} onClick={() => void perform({ mode: 'eligible' })}>
          {t('ui.settingsStorageSection.runDueCleanup')}
        </Button>
        <Button
          disabled={!available || busy || Boolean(overview?.blockedReason)}
          onClick={() => void perform({ mode: 'all-caches', categories: ['previews', 'analytics', 'statistics', 'http', 'code', 'auxiliary'] })}
        >
          {t('ui.settingsStorageSection.clearRebuildableCaches')}
        </Button>
      </div>
      <div role="status" aria-live="polite">
        {busy
          ? t('ui.settingsStorageSection.checkingStorage')
          : overview
            ? t('ui.settingsStorageSection.checkedCheckedAt', { checkedAt: new Date(overview.checkedAt).toLocaleString(locale) })
            : !available
              ? t('ui.settingsStorageSection.storageChecksAreAvailableInTheDesktop')
              : ''}
      </div>
      {error && (
        <p role="alert" className="storage-error">
          {error}
        </p>
      )}
      {overview?.blockedReason && (
        <p role="alert" className="storage-error">
          {t('ui.settingsStorageSection.cleanupBlockedReason', { reason: overview.blockedReason ?? '' })}
        </p>
      )}
      {overview && (
        <>
          <div className="storage-table-scroll">
            <table className="storage-table">
              <thead>
                <tr>
                  <th>{t('ui.settingsStorageSection.storageArea')}</th>
                  <th>{t('ui.settingsStorageSection.used')}</th>
                  <th>{t('ui.settingsStorageSection.budget')}</th>
                  <th>{t('ui.settingsStorageSection.reclaimable')}</th>
                </tr>
              </thead>
              <tbody>
                {overview.groups.map((group) => (
                  <tr key={group.category}>
                    <th scope="row">{storageCategoryLabel(group.category, t)}</th>
                    <td>{formatStorageBytes(group.bytes, locale, t)}</td>
                    <td>{group.budget === null ? t('utils.display.noValue') : formatStorageBytes(group.budget, locale, t)}</td>
                    <td>{formatStorageBytes(group.reclaimableBytes, locale, t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="storage-hint">{t('ui.settingsStorageSection.analyticsAtMost256MiBPerRepository')}</p>
          {overview.removedRepositories.some((entry) => entry.expiresAt > overview.checkedAt) && (
            <SettingsDisclosure title={t('ui.settingsStorageSection.reopenRemovedRepositories')}>
              {overview.removedRepositories
                .filter((entry) => entry.expiresAt > overview.checkedAt)
                .map((ticket) => (
                  <div className="storage-return" key={ticket.entry.path}>
                    <span>
                      {ticket.entry.path}
                      <small>{t('ui.settingsStorageSection.restorationDeadline', { date: new Date(ticket.expiresAt).toLocaleDateString(locale) })}</small>
                    </span>
                    <Button
                      disabled={busy}
                      onClick={() => {
                        setBusy(true);
                        void storageClient
                          .restore(ticket.entry.path)
                          .then(async (result) => {
                            if (!result.success) throw new Error(result.error);
                            await perform();
                          })
                          .catch((failure) => setError(String(failure)))
                          .finally(() => setBusy(false));
                      }}
                    >
                      {t('ui.settingsStorageSection.reopen')}
                    </Button>
                  </div>
                ))}
            </SettingsDisclosure>
          )}
          <SettingsDisclosure title={t('ui.settingsStorageSection.associationsProtectionAndUnclearData')}>
            {overview.issues.length === 0 ? (
              <p>{t('ui.settingsStorageSection.noUnclearDataFound')}</p>
            ) : (
              <ul className="storage-issues">
                {overview.issues.map((issue, index) => (
                  <li key={`${issue.path}-${index}`}>
                    <span>{storageReasonLabel(issue.reason, t)}</span>
                    {issue.path && <code>{issue.path}</code>}
                  </li>
                ))}
              </ul>
            )}
          </SettingsDisclosure>
          <SettingsDisclosure title={t('ui.settingsStorageSection.cleanupReportsAtMost301MiB')}>
            {overview.reports
              .slice()
              .reverse()
              .map((report, index) => (
                <details key={`${report.startedAt}-${index}`}>
                  <summary>
                    {t('ui.settingsStorageSection.cleanupResult', {
                      date: new Date(report.finishedAt).toLocaleString(locale),
                      size: formatStorageBytes(report.removedBytes, locale, t),
                      files: t('ui.counts.files', { count: report.removedFiles, value: report.removedFiles.toLocaleString(locale) }),
                    })}
                  </summary>
                  {[...(report.removed || []), ...report.deferred].map((item, i) => (
                    <p key={i}>
                      <RichMessage messageKey="ui.common.labelValue" values={{ label: storageReasonLabel(item.reason, t), value: <code>{item.path}</code> }} />
                    </p>
                  ))}
                  {report.removedRepositories.map((repo) => (
                    <p key={repo}>
                      <RichMessage messageKey="ui.settingsStorageSection.confirmedMissingFor90Days" values={{ repository: <code>{repo}</code> }} />
                    </p>
                  ))}
                  {report.errors.map((failure, i) => (
                    <p className="storage-error" key={i}>
                      {failure}
                    </p>
                  ))}
                </details>
              ))}
          </SettingsDisclosure>
        </>
      )}
      {variant === 'main' && branchBackupClient.isAvailable() && (
        <div className="settings-inline-actions">
          <Button onClick={() => requestSettingsDestination({ id: 'branch-backups', tab: 'backups' })}>
            {t('ui.settingsStorageSection.openRepositoryBackups')}
          </Button>
        </div>
      )}
      <SettingsDisclosure title={t('ui.settingsStorageSection.explicitlyCleanRecoveryBackups')}>
        <p className="storage-hint">{t('ui.settingsStorageSection.openOrUnclearOperationsAreRetainedCompleted')}</p>
        <Button disabled={!available || busy} onClick={() => void loadRecovery()}>
          {t('ui.settingsStorageSection.showCompletedOperations')}
        </Button>
        {backups?.length === 0 && <p>{t('ui.settingsStorageSection.noCompletedOperationsAvailable')}</p>}
        {recoveryRepos.map((repo) => (
          <fieldset className="storage-recovery" key={repo}>
            <legend>{repo}</legend>
            {backups!
              .filter((entry) => entry.repoPath === repo)
              .map((entry) => (
                <label key={entry.id}>
                  <input
                    type="checkbox"
                    checked={chosen.has(`${repo}:${entry.id}`)}
                    onChange={(event) =>
                      setChosen((prior) => {
                        const next = new Set(prior);
                        if (event.target.checked) next.add(`${repo}:${entry.id}`);
                        else next.delete(`${repo}:${entry.id}`);
                        return next;
                      })
                    }
                  />
                  <span>
                    {new Date(entry.createdAt).toLocaleString(locale)}
                    <code>{entry.objectId ? entry.reference : t('ui.settingsStorageSection.completedJournalWithoutGitBackupReference')}</code>
                    {entry.kind === 'branch-repair' && <small>{t('ui.settingsStorageSection.gitMetadataBeforeBranchRepair')}</small>}
                  </span>
                </label>
              ))}
            <Button
              disabled={busy || !backups!.some((entry) => entry.repoPath === repo && chosen.has(`${repo}:${entry.id}`))}
              onClick={() => {
                setBusy(true);
                setError('');
                void storageClient
                  .removeRecovery({
                    repoPath: repo,
                    ids: backups!.filter((entry) => entry.repoPath === repo && chosen.has(`${repo}:${entry.id}`)).map((entry) => entry.id),
                  })
                  .then(async (result) => {
                    if (!result.success) throw new Error(result.error);
                    await loadRecovery();
                  })
                  .catch((failure) => setError(String(failure)))
                  .finally(() => setBusy(false));
              }}
            >
              {t('ui.settingsStorageSection.removeSelectedBackups')}
            </Button>
          </fieldset>
        ))}
      </SettingsDisclosure>
    </SettingsSection>
  );
}
