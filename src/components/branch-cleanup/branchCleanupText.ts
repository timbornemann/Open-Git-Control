import type { CatalogTranslateFn } from '@/i18n';
import type { BranchCleanupReason } from '@/shared/ipc/branchCleanup';

export function branchCleanupReasonText(reason: BranchCleanupReason, t: CatalogTranslateFn) {
  const labels: Record<BranchCleanupReason['code'], string> = {
    merged: t('ui.branchCleanupText.containedInTheComparisonTarget'),
    'merged-request': t('ui.branchCleanupText.integratedThroughAVerifiedPullMergeRequest'),
    'upstream-gone': t('ui.branchCleanupText.trackedUpstreamWasRemovedOnTheServer'),
    'remote-removed': t('ui.branchCleanupText.theConfiguredRemoteWasRemoved'),
    inactive: t('ui.branchCleanupText.noCommitForAtLeast90Days'),
    'not-candidate': t('ui.branchCleanupText.notMergedNoEvidenceOfAnOrphaned'),
    'manual-review': t('ui.branchCleanupText.noIntegrationCouldBeVerifiedDeletionRequires'),
    current: t('ui.branchCleanupText.currentlyCheckedOutBranch'),
    worktree: t('ui.branchCleanupText.assignedToAWorktree'),
    protected: t('ui.branchCleanupText.protectedBranchOrComparisonTarget'),
    'primary-name': t('ui.branchCleanupText.protectedName'),
    'other-comparison': t('ui.branchCleanupText.otherComparison'),
    'remote-default': t('ui.branchCleanupText.remoteDefault'),
    'unknown-default': t('ui.branchCleanupText.unknownDefault'),
    'open-request': t('ui.branchCleanupText.usedByAnOpenPullMergeRequest'),
    operation: t('ui.branchCleanupText.aGitOperationIsInProgress'),
    'incomplete-history': t('ui.branchCleanupText.historyDoesNotAllowACompleteInspection'),
    'missing-target': t('ui.branchCleanupText.aComparisonTargetMustBeSelected'),
    'remote-unavailable': t('ui.branchCleanupText.theServerInventoryCouldNotBeFully'),
    'unknown-protection': t('ui.branchCleanupText.protectionRulesOrOpenRequestsCouldNot'),
    'endpoint-isolation': t('ui.branchCleanupText.thisGitCannotIsolateTheServerEndpoint'),
    'local-work': t('ui.branchCleanupText.theLocalCounterpartIsInUse'),
    'planner-work': t('ui.branchCleanupText.assignedToAnOngoingPlannerTask'),
  };
  return reason.detail && reason.code !== 'inactive' ? t('ui.common.labelValue', { label: labels[reason.code], value: reason.detail }) : labels[reason.code];
}

export const expiredInspectionCode = 'expired';

export function branchCleanupMessage(message: string, t: CatalogTranslateFn) {
  const labels: Record<string, string> = {
    changed: t('ui.branchCleanupText.theInspectedStateChangedInspectAgain'),
    [expiredInspectionCode]: t('ui.branchCleanupText.thisInspectionExpiredOrIsNoLonger'),
    cancelled: t('ui.branchCleanupText.cancelledNoFurtherDeletionsStarted'),
    'server-not-deleted': t('ui.branchCleanupText.theSelectedServerCounterpartWasNotConfirmed'),
    deleted: t('ui.branchCleanupText.branchDeleted'),
  };
  return labels[message] ?? message;
}

export function branchCleanupPhase(phase: string, t: CatalogTranslateFn) {
  const [key, ...detail] = phase.split(':');
  const labels: Record<string, string> = {
    checking: t('ui.branchCleanupText.checkingRepositoryAndDeletionSafeguards'),
    remotes: t('ui.branchCleanupText.refreshingRemoteData'),
    branches: t('ui.branchCleanupText.analyzingBranches'),
    deleting: t('ui.branchCleanupText.cleaningUpTheConfirmedSelection'),
  };
  return `${labels[key] ?? labels.checking}${detail.length ? ` ${detail.join(':').trim()}` : ''}`;
}
