import { catalogMessageAliases } from '@/components/catalogMessageAliases';
import { translateFromCatalog } from '@/i18nCore';
import { APP_LANGUAGES } from '@/shared/languages';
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

const untrackSourceMessages = catalogMessageAliases({
  'native.backend.untrackFiles.repositoryChangedInspectFilesAgain': 'ui.untrackFilesText.repositoryChangedInspectTheFilesAgain',
  'native.backend.untrackFiles.tooManyMatchingFilesChooseSmallerFolderSingle': 'ui.untrackFilesText.tooManyMatchingFilesChooseASmaller',
  'native.backend.untrackFiles.previewBelongsAnotherWindowRepository': 'ui.untrackFilesText.thisPreviewBelongsToAnotherWindowOr',
  'native.backend.untrackFiles.selectionContainsUnavailableFile': 'ui.untrackFilesText.theSelectionContainsABlockedOrUnavailable',
  'native.backend.gitScheduler.gitOperationAborted': 'ui.untrackFilesText.cancelledTheRemovalWasNotPublished',
  'native.backend.privateIndex.gitIndexChangedOutsideLockYourDraftKept': 'ui.untrackFilesText.anotherProcessChangedTheIndexTheRemoval',
  'native.backend.untrackFilesSnapshot.incompleteUnsupportedGitResponse': 'ui.untrackFilesText.theGitResponseIsIncompleteOrUnsupported',
  'native.backend.untrackFilesSnapshot.incompleteGitIndexResponse': 'ui.untrackFilesText.theGitIndexCouldNotBeRead',
  'native.backend.untrackFilesSnapshot.cannotDetermineCurrentBranchAndHEAD': 'ui.untrackFilesText.cannotDetermineTheCurrentBranchAndHead',
});
// Node's AbortError is external and can accompany the application's cancellation response.
untrackSourceMessages.set('The operation was aborted', 'ui.untrackFilesText.cancelledTheRemovalWasNotPublished');
const busyMessages = APP_LANGUAGES.map((language) =>
  translateFromCatalog(language, 'native.backend.privateIndex.gitIndexBusyCloseOtherGitOperationAnd', { detail: '' }).trim(),
);

export function untrackErrorText(error: string, t: CatalogTranslateFn): string {
  const key = untrackSourceMessages.get(error);
  if (key) return t(key);
  if (busyMessages.some((prefix) => error.startsWith(prefix)) || error.startsWith('The Git index is busy.'))
    return t('ui.untrackFilesText.theGitIndexIsBusyFinishThe');
  return error;
}
