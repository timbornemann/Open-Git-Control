import { catalogMessageAliases } from '@/components/catalogMessageAliases';
import type { CatalogTranslateFn } from '@/i18n';
export function branchChangeLabels(restore: boolean, step: number, busy: boolean, result: boolean, t: CatalogTranslateFn) {
  return {
    title: restore ? t('ui.branchChangeText.restoreParkedChanges') : t('ui.branchChangeText.changesWhenSwitchingBranches'),
    cancel: busy ? t('ui.common.cancel') : result ? t('ui.common.close') : restore ? t('ui.branchChangeText.later') : t('ui.common.cancel'),
    confirm: restore ? t('ui.branchChangeText.restore') : step === 0 ? t('ui.branchChangeText.nextChooseAction') : t('ui.branchChangeText.carryAndSwitch'),
  };
}
const sourceMessages = catalogMessageAliases({
  'native.output.branchChangeState.readingRepositoryAndWorktrees': 'ui.branchChangeText.readingRepositoryAndWorktrees',
  'native.output.branchChangeState.checkingChangedFileContents': 'ui.branchChangeText.checkingChangedFileContents',
  'native.output.branchChangeState.checkingIndexAndWorkingChanges': 'ui.branchChangeText.checkingIndexAndWorkingChanges',
  'native.output.branchChange.checkingWorktreesAndActiveGitOperations': 'ui.branchChangeText.checkingWorktreesAndActiveGitOperations',
  'native.output.branchChange.checkingCheckoutTarget': 'ui.branchChangeText.checkingCheckoutTarget',
  'native.output.branchChange.removingRestoredBackup': 'ui.branchChangeText.removingTheRestoredBackup',
  'native.output.branchChangeGit.handleModifiedSubmodulesNestedRepositoriesBeforeParkingChanges':
    'ui.branchChangeText.handleModifiedSubmodulesOrNestedRepositoriesBefore',
  'native.backend.branchChange.anotherBranchChangeOperationRunning': 'ui.branchChangeText.anotherBranchChangeOperationIsRunning',
  'native.backend.branchChangeGit.branchNameAlreadyInUse': 'ui.branchChangeText.theBranchNameIsAlreadyInUse',
  'native.backend.branchChangeGit.checkoutTargetMissingRefreshBranchList': 'ui.branchChangeText.theCheckoutTargetIsMissingRefreshThe',
  'native.backend.branchChange.parkedChangesNoLongerAvailable': 'ui.branchChangeText.theParkedChangesAreNoLongerAvailable',
  'native.backend.branchChange.worktreeNotReadyRestoreSavedChanges': 'ui.branchChangeText.theWorktreeIsNotReadyToRestore',
  'native.backend.branchChange.branchChangeChoiceDoesNotMatchTaskCheckout': 'ui.branchChangeText.theBranchChangeChoiceDoesNotMatch',
  'native.backend.branchChange.reviewRestorationStateBeforeApplyingAgain': 'ui.branchChangeText.reviewTheRestorationStateBeforeApplyingAgain',
  'native.backend.branchChange.workingStateChangedBeforeCheckoutStashRetained': 'ui.branchChangeText.theWorkingStateChangedBeforeCheckoutThe',
  'native.backend.branchChange.checkoutTargetChangedStashRetained': 'ui.branchChangeText.theCheckoutTargetChangedTheStashIs',
  'native.backend.branchChange.targetRevisionChangedDuringCheckoutReviewSavedChanges': 'ui.branchChangeText.theTargetRevisionChangedDuringCheckoutReview',
  'native.backend.branchChangeGit.savedChangesDifferFromReviewedState': 'ui.branchChangeText.theSavedChangesDifferFromTheReviewed',
  'native.backend.branchChangeGit.savedNewFilesDifferFromReviewedState': 'ui.branchChangeText.theSavedNewFilesDifferFromThe',
  'native.backend.branchChange.gitDidNotCreateExpectedStash': 'ui.branchChangeText.gitDidNotCreateTheExpectedStash',
  'native.backend.branchChange.changesRestoredStashStackChangedSoBackupRetained': 'ui.branchChangeText.changesRestoredTheStashStackChangedSo',
  'native.backend.branchChange.changesRestoredBackupCouldNotSafelyRemoved': 'ui.branchChangeText.changesRestoredTheBackupCouldNotBe',
  'native.backend.branchChange.changesRestoredResultingStateCouldNotVerifiedSo': 'ui.branchChangeText.changesRestoredTheResultingStateCouldNot',
  'native.output.branchChangeGit.createInitialCommitBeforeParkingChanges': 'ui.branchChangeText.createTheInitialCommitBeforeParkingChanges',
  'native.output.branchChangeGit.finishActiveGitOperationFirst': 'ui.branchChangeText.finishTheActiveGitOperationFirst',
  'native.output.branchChangeGit.resolveExistingConflictsFirst': 'ui.branchChangeText.resolveExistingConflictsFirst',
  'native.output.branchChangeGit.commitStashChangesInsideModifiedSubmodulesFirst': 'ui.branchChangeText.commitOrStashChangesInsideModifiedSubmodules',
  'native.output.branchChange.targetBranchCheckedOutInAnotherWorktree': 'ui.branchChangeText.theTargetBranchIsCheckedOutIn',
  'native.output.branchChange.restoreTheseChangesInTheirOriginalWorktree': 'ui.branchChangeText.restoreTheseChangesInTheirOriginalWorktree',
  'native.output.branchChange.commitParkCurrentChangesBeforeRestoring': 'ui.branchChangeText.commitOrParkTheCurrentChangesBefore',
  'native.backend.branchChange.savedStashMissing': 'ui.branchChangeText.theSavedStashIsMissing',
  'native.output.branchChange.reviewPreviousRestorationBeforeApplyingTheseChangesAgain': 'ui.branchChangeText.reviewThePreviousRestorationBeforeApplyingThese',
  'native.output.branchChange.savingReviewedChanges': 'ui.branchChangeText.savingReviewedChanges',
  'native.output.branchChange.switchingBranch': 'ui.branchChangeText.switchingBranch',
  'native.output.branchChange.restoringChangesAndStagedState': 'ui.branchChangeText.restoringChangesAndStagedState',
  'native.backend.branchChange.workingStateChangedReviewBranchChangeAgain': 'ui.branchChangeText.theWorkingStateChangedReviewTheBranch',
  'native.backend.branchChange.checkoutTargetChangedReviewItAgain': 'ui.branchChangeText.theCheckoutTargetChangedReviewItAgain',
  'native.backend.branchChange.branchChangePreviewExpiredReviewChangesAgain': 'ui.branchChangeText.theBranchChangePreviewExpiredReviewThe',
  'native.output.branchChange.savedStashMissing': 'ui.branchChangeText.theSavedStashIsMissing',
});

export function branchChangeText(message: string, t: CatalogTranslateFn) {
  const key = sourceMessages.get(message);
  return key ? t(key) : message;
}
