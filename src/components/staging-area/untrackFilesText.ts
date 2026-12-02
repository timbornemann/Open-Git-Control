import type { CatalogTranslateFn } from '@/i18n';
import type { UntrackBlockReason, UntrackScopeOption } from '@/shared/ipc/untrackFiles';

export function untrackScopeText(option: UntrackScopeOption, t: CatalogTranslateFn): string {
  switch (option.kind) {
    case 'file':
      return t('ui.untrackFilesText.fileValue', { value: option.value });
    case 'directory':
      return t('ui.untrackFilesText.folderValue', { value: option.value });
    case 'topDirectory':
      return t('ui.untrackFilesText.topLevelFolderValue', { value: option.value });
    case 'extension':
      return t('ui.untrackFilesText.fileTypeThroughoutTheRepositoryValue', { value: option.value });
  }
}

export function untrackBlockText(reason: UntrackBlockReason, t: CatalogTranslateFn): string {
  switch (reason) {
    case 'indexOnly':
      return t('ui.untrackFilesText.contentExistsOnlyInStagingSaveIt');
    case 'conflict':
      return t('ui.untrackFilesText.fileHasUnresolvedConflicts');
    case 'submodule':
      return t('ui.untrackFilesText.submodulesCannotBeUntrackedHere');
    case 'unsupported':
      return t('ui.untrackFilesText.thisIndexEntryCannotBeSafelyUntracked');
    case 'unreadable':
      return t('ui.untrackFilesText.workingFileCannotBeReadSafely');
    case 'tooLarge':
      return t('ui.untrackFilesText.fileIsTooLargeForThisContent');
  }
}

export function untrackPhaseText(phase: string, t: CatalogTranslateFn): string {
  switch (phase) {
    case 'validate':
      return t('ui.untrackFilesText.recheckingSelectionAndCurrentWorkingState');
    case 'prepare':
      return t('ui.untrackFilesText.preparingRemovalInAPrivateIndexCopy');
    case 'publish':
      return t('ui.untrackFilesText.publishingTheVerifiedIndexChange');
    default:
      return t('ui.untrackFilesText.checkingTrackedFilesIgnoreRulesAndContents');
  }
}

export function untrackErrorText(error: string, t: CatalogTranslateFn): string {
  const messages: Record<string, string> = {
    'Repository changed. Inspect the files again.': t('ui.untrackFilesText.repositoryChangedInspectTheFilesAgain'),
    'Too many matching files. Choose a smaller folder or a single file.': t('ui.untrackFilesText.tooManyMatchingFilesChooseASmaller'),
    'This preview belongs to another window or repository.': t('ui.untrackFilesText.thisPreviewBelongsToAnotherWindowOr'),
    'The selection contains an unavailable file.': t('ui.untrackFilesText.theSelectionContainsABlockedOrUnavailable'),
    'Git operation was aborted.': t('ui.untrackFilesText.cancelledTheRemovalWasNotPublished'),
    'The operation was aborted': t('ui.untrackFilesText.cancelledTheRemovalWasNotPublished'),
    'The Git index changed outside the lock. Your draft was kept.': t('ui.untrackFilesText.anotherProcessChangedTheIndexTheRemoval'),
    'Incomplete or unsupported Git response.': t('ui.untrackFilesText.theGitResponseIsIncompleteOrUnsupported'),
    'Incomplete Git index response.': t('ui.untrackFilesText.theGitIndexCouldNotBeRead'),
    'Cannot determine the current branch and HEAD.': t('ui.untrackFilesText.cannotDetermineTheCurrentBranchAndHead'),
  };
  if (error.startsWith('The Git index is busy.')) return t('ui.untrackFilesText.theGitIndexIsBusyFinishThe');
  return messages[error] ?? error;
}
