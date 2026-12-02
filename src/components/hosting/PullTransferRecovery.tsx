import { useI18n } from '@/i18n';
import { AlertTriangle, FolderOpen, GitBranch, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { GitPullRecoveryDto, RemoteTransferOperations } from '@/types/remoteTransfers';
import './pullTransferRecovery.css';

type Input = RemoteTransferOperations['pull']['input'];
export function PullTransferRecovery({
  failedPull,
  busy,
  retry,
  openWorkspace,
  recovery,
  switchToDefault,
}: {
  failedPull: Input;
  busy: boolean;
  retry: (input: Input) => void;
  openWorkspace: () => void;
  recovery: GitPullRecoveryDto | null;
  switchToDefault: () => void;
}) {
  const { t } = useI18n();
  const missingBranch = recovery && !recovery.branchExists;
  const branchAvailable = recovery?.branchExists;
  const defaultBranch = missingBranch ? recovery.defaultBranch : null;
  const mode =
    failedPull.mode === 'rebase'
      ? t('ui.pullRequestPanel.rebase')
      : failedPull.mode === 'merge'
        ? t('ui.pullRequestPanel.merge')
        : failedPull.mode === 'ff-only'
          ? t('ui.pullTransferRecovery.fastForwardOnly')
          : failedPull.mode === 'no-ff'
            ? t('ui.pullTransferRecovery.mergeNoFastForward')
            : t('ui.pullTransferRecovery.gitConfiguration');
  return (
    <section className="pull-recovery">
      <div className="pull-recovery__heading">
        <AlertTriangle size={23} aria-hidden="true" />
        <div>
          <h4>
            {branchAvailable
              ? t('ui.pullTransferRecovery.pullSourceAvailableAgain')
              : recovery
                ? t('ui.pullTransferRecovery.remoteBranchNotFound')
                : t('ui.pullTransferRecovery.pullWasInterrupted')}
          </h4>
          <p>{t('ui.pullTransferRecovery.reviewTheNextStepBeforeRetryingThe')}</p>
        </div>
      </div>
      <dl className="pull-recovery__source">
        <div>
          <dt>{t('ui.pullTransferRecovery.pullSource')}</dt>
          <dd>
            <code>
              {failedPull.remote}/{failedPull.branch}
            </code>
          </dd>
        </div>
        <div>
          <dt>{t('ui.pullTransferRecovery.pullStrategy')}</dt>
          <dd>{mode}</dd>
        </div>
      </dl>
      <p className="pull-recovery__explanation">
        {branchAvailable
          ? t('ui.pullTransferRecovery.theBranchIsAvailableOnTheRemote')
          : missingBranch
            ? t('ui.pullTransferRecovery.aRemoteBranchCanBeDeletedAfter')
            : t('ui.pullTransferRecovery.inspectLocalChangesAndConflictsInThe')}
      </p>
      <div className="pull-recovery__next">
        {branchAvailable ? (
          <RefreshCw size={19} aria-hidden="true" />
        ) : defaultBranch ? (
          <GitBranch size={19} aria-hidden="true" />
        ) : (
          <FolderOpen size={19} aria-hidden="true" />
        )}
        <div>
          <h4>
            {branchAvailable
              ? t('ui.pullTransferRecovery.sourceIsAvailableAgain')
              : defaultBranch
                ? t('ui.pullTransferRecovery.continueOnAnExistingBranch')
                : t('ui.pullTransferRecovery.checkTheWorkingStateFirst')}
          </h4>
          {missingBranch && !defaultBranch && <p>{t('ui.pullTransferRecovery.theDefaultBranchCouldNotBeDetermined')}</p>}
          {defaultBranch && <p>{t('ui.pullTransferRecovery.switchesToTheDefaultBranchRunThe')}</p>}
          {!recovery && <p>{t('ui.pullTransferRecovery.openTheFilesSaveUncommittedChangesOr')}</p>}
          <Button variant="primary" disabled={busy} onClick={branchAvailable ? () => retry(failedPull) : defaultBranch ? switchToDefault : openWorkspace}>
            {branchAvailable
              ? t('ui.pullTransferRecovery.retryThisPullSource')
              : defaultBranch
                ? t('ui.pullTransferRecovery.switchToName', { name: defaultBranch.name })
                : t('ui.pullTransferRecovery.openWorkspace')}
          </Button>
        </div>
      </div>
      {branchAvailable || defaultBranch ? (
        <Button variant="ghost" disabled={busy} icon={<FolderOpen size={14} aria-hidden="true" />} onClick={openWorkspace}>
          {t('ui.pullTransferRecovery.openWorkspace')}
        </Button>
      ) : !recovery ? (
        <div className="pull-recovery__alternative">
          <p>{t('ui.pullTransferRecovery.alreadyCheckedTheWorkingStateRetryWith')}</p>
          <Button disabled={busy} icon={<RefreshCw size={14} aria-hidden="true" />} onClick={() => retry(failedPull)}>
            {t('ui.pullTransferRecovery.retryThisPullSource')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
