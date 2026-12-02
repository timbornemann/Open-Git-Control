import { FolderGit2, History, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';
import { useI18n } from '@/i18n';
import { DangerConfirm } from './DangerConfirm';
import type { RecoveryCenterProps } from './recovery-center/recoveryCenterUtils';
import { useRecoveryCenter } from './recovery-center/useRecoveryCenter';
import { RecoveryHistory } from './recovery-center/RecoveryHistory';
import { RecoveryActions } from './recovery-center/RecoveryActions';
import { RecoveryNotice } from './recovery-center/RecoveryNotice';
import { BranchRepairPanel } from './recovery-center/BranchRepairPanel';
import { branchBackupClient, branchRecoveryClient } from '@/services/branchRecoveryClient';
import type { BranchHeadProblem } from '@/shared/ipc/branchRecovery';
import { useOpenSettingsGroup } from '@/hooks/useOpenSettingsGroup';

export function RecoveryCenter(props: RecoveryCenterProps & { headProblem?: BranchHeadProblem | null }) {
  const { t } = useI18n();
  const canRepair = branchRecoveryClient.isAvailable();
  const openSettings = useOpenSettingsGroup();
  const canManageBackups = openSettings && branchBackupClient.isAvailable();
  const showBranchRepair = Boolean(props.headProblem && canRepair);
  const state = useRecoveryCenter({ ...props, repoPath: showBranchRepair ? null : props.repoPath });
  const { entries, selected, isLoading, isBusy, isAvailable, loadReflog, loadIssue, dangerAction, setDangerAction } = state;
  return (
    <section className="recovery-center" data-tutorial="recovery" data-loading={isLoading} aria-label={t('ui.recoveryCenter.recoveryCenter')}>
      {(!showBranchRepair || canManageBackups) && (
        <header className="recovery-center__intro">
          {!showBranchRepair && <p>{t('ui.recoveryCenter.findEarlierCommitsAndContinueWorkingOn')}</p>}
          <div className="recovery-center__intro-actions">
            {canManageBackups && (
              <Button size="xs" variant="ghost" onClick={() => openSettings({ id: 'branch-backups', tab: 'backups' })}>
                {t('ui.recoveryCenter.repositoryBackups')}
              </Button>
            )}
            {!showBranchRepair && (
              <Button
                data-tutorial="recovery-refresh"
                size="xs"
                variant="ghost"
                icon={isLoading ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                disabled={isLoading || isBusy || !props.repoPath || !isAvailable}
                onClick={() => void loadReflog()}
              >
                {t('ui.common.refresh')}
              </Button>
            )}
          </div>
        </header>
      )}
      {props.repoPath && isAvailable && canRepair && (
        <BranchRepairPanel
          key={props.repoPath}
          repoPath={props.repoPath}
          refreshTrigger={props.refreshTrigger}
          observedProblem={props.headProblem}
          onRepaired={props.onRepoChanged}
        />
      )}
      {showBranchRepair ? null : !props.repoPath || !isAvailable ? (
        <div className="recovery-center__empty">
          <FolderGit2 size={28} aria-hidden="true" />
          <h2>{!props.repoPath ? t('ui.recoveryCenter.openARepository') : t('ui.recoveryCenter.gitIsUnavailable')}</h2>
          <p>{!props.repoPath ? t('ui.recoveryCenter.openALocalRepositoryToSeeIts') : t('ui.recoveryCenter.checkTheGitInstallationInSettingsApp')}</p>
        </div>
      ) : (
        <div className="recovery-center__layout">
          <RecoveryHistory state={state} />
          <main className="recovery-center__detail" aria-label={t('ui.recoveryCenter.selectedRecoveryPoint')}>
            {entries.length > 0 && <RecoveryNotice issue={loadIssue} onRetry={() => void loadReflog()} busy={isLoading || isBusy} />}
            {selected ? (
              <RecoveryActions state={state} />
            ) : (
              <div className="recovery-center__empty">
                <History size={28} aria-hidden="true" />
                <h2>{t('ui.recoveryCenter.chooseAnEarlierState')}</h2>
                <p>{t('ui.recoveryCenter.selectAnEntryInTheHistoryRecovery')}</p>
              </div>
            )}
          </main>
        </div>
      )}
      {dangerAction && (
        <DangerConfirm
          open
          title={dangerAction.title}
          message={dangerAction.message}
          contextItems={dangerAction.contextItems}
          irreversible={dangerAction.irreversible}
          consequences={dangerAction.consequences}
          confirmLabel={dangerAction.confirmLabel}
          onCancel={() => setDangerAction(null)}
          onConfirm={() => {
            setDangerAction(null);
            void dangerAction.run();
          }}
        />
      )}
    </section>
  );
}
