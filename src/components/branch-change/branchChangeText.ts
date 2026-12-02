import type { CatalogTranslateFn } from '@/i18n';
export function branchChangeLabels(restore: boolean, step: number, busy: boolean, result: boolean, t: CatalogTranslateFn) {
  return {
    title: restore ? t('ui.branchChangeText.restoreParkedChanges') : t('ui.branchChangeText.changesWhenSwitchingBranches'),
    cancel: busy ? t('ui.common.cancel') : result ? t('ui.common.close') : restore ? t('ui.branchChangeText.later') : t('ui.common.cancel'),
    confirm: restore ? t('ui.branchChangeText.restore') : step === 0 ? t('ui.branchChangeText.nextChooseAction') : t('ui.branchChangeText.carryAndSwitch'),
  };
}
export function branchChangeText(message: string, t: CatalogTranslateFn) {
  const pairs: Record<string, string> = {
    'Reading repository and worktrees': 'ui.branchChangeText.readingRepositoryAndWorktrees',
    'Checking changed file contents': 'ui.branchChangeText.checkingChangedFileContents',
    'Checking index and working changes': 'ui.branchChangeText.checkingIndexAndWorkingChanges',
    'Checking worktrees and active Git operations': 'ui.branchChangeText.checkingWorktreesAndActiveGitOperations',
    'Checking checkout target': 'ui.branchChangeText.checkingCheckoutTarget',
    'Removing the restored backup': 'ui.branchChangeText.removingTheRestoredBackup',
    'Handle modified submodules or nested repositories before parking changes.': 'ui.branchChangeText.handleModifiedSubmodulesOrNestedRepositoriesBefore',
    'Another branch-change operation is running.': 'ui.branchChangeText.anotherBranchChangeOperationIsRunning',
    'The branch name is already in use.': 'ui.branchChangeText.theBranchNameIsAlreadyInUse',
    'The checkout target is missing. Refresh the branch list.': 'ui.branchChangeText.theCheckoutTargetIsMissingRefreshThe',
    'The parked changes are no longer available.': 'ui.branchChangeText.theParkedChangesAreNoLongerAvailable',
    'The worktree is not ready to restore the saved changes.': 'ui.branchChangeText.theWorktreeIsNotReadyToRestore',
    'The branch-change choice does not match the task checkout.': 'ui.branchChangeText.theBranchChangeChoiceDoesNotMatch',
    'Review the restoration state before applying again.': 'ui.branchChangeText.reviewTheRestorationStateBeforeApplyingAgain',
    'The working state changed before checkout. The stash is retained.': 'ui.branchChangeText.theWorkingStateChangedBeforeCheckoutThe',
    'The checkout target changed. The stash is retained.': 'ui.branchChangeText.theCheckoutTargetChangedTheStashIs',
    'The target revision changed during checkout. Review the saved changes before restoring.':
      'ui.branchChangeText.theTargetRevisionChangedDuringCheckoutReview',
    'The saved changes differ from the reviewed state.': 'ui.branchChangeText.theSavedChangesDifferFromTheReviewed',
    'The saved new files differ from the reviewed state.': 'ui.branchChangeText.theSavedNewFilesDifferFromThe',
    'Git did not create the expected stash.': 'ui.branchChangeText.gitDidNotCreateTheExpectedStash',
    'Changes restored. The stash stack changed, so the backup was retained.': 'ui.branchChangeText.changesRestoredTheStashStackChangedSo',
    'Changes restored. The backup could not be safely removed.': 'ui.branchChangeText.changesRestoredTheBackupCouldNotBe',
    'Changes restored. The resulting state could not be verified, so the backup was retained.': 'ui.branchChangeText.changesRestoredTheResultingStateCouldNot',
    'Create the initial commit before parking changes.': 'ui.branchChangeText.createTheInitialCommitBeforeParkingChanges',
    'Finish the active Git operation first.': 'ui.branchChangeText.finishTheActiveGitOperationFirst',
    'Resolve existing conflicts first.': 'ui.branchChangeText.resolveExistingConflictsFirst',
    'Commit or stash changes inside modified submodules first.': 'ui.branchChangeText.commitOrStashChangesInsideModifiedSubmodules',
    'The target branch is checked out in another worktree.': 'ui.branchChangeText.theTargetBranchIsCheckedOutIn',
    'Restore these changes in their original worktree.': 'ui.branchChangeText.restoreTheseChangesInTheirOriginalWorktree',
    'Commit or park the current changes before restoring.': 'ui.branchChangeText.commitOrParkTheCurrentChangesBefore',
    'The saved stash is missing.': 'ui.branchChangeText.theSavedStashIsMissing',
    'Review the previous restoration before applying these changes again.': 'ui.branchChangeText.reviewThePreviousRestorationBeforeApplyingThese',
    'Saving reviewed changes': 'ui.branchChangeText.savingReviewedChanges',
    'Switching branch': 'ui.branchChangeText.switchingBranch',
    'Restoring changes and staged state': 'ui.branchChangeText.restoringChangesAndStagedState',
    'The working state changed. Review the branch change again.': 'ui.branchChangeText.theWorkingStateChangedReviewTheBranch',
    'The checkout target changed. Review it again.': 'ui.branchChangeText.theCheckoutTargetChangedReviewItAgain',
    'The branch-change preview expired. Review the changes again.': 'ui.branchChangeText.theBranchChangePreviewExpiredReviewThe',
  };
  return pairs[message] ? t(pairs[message]) : message;
}
