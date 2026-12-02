import type { CatalogTranslateFn } from '@/i18n';
import type { CommitMessageEditBlock, CommitMessageEditBlockContext, CommitMessageEditPhase } from '@/shared/ipc/commitMessageEdit';

export function commitEditBlockText(reason: CommitMessageEditBlock, t: CatalogTranslateFn): string {
  const messages: Record<CommitMessageEditBlock, string> = {
    bare: 'ui.commitMessageEditText.bareRepositoriesCannotBeEditedHere',
    shallow: 'ui.commitMessageEditText.fetchTheCompleteRepositoryHistoryFirst',
    detached: 'ui.commitMessageEditText.checkOutALocalBranchFirst',
    operation: 'ui.commitMessageEditText.completeOrAbortTheCurrentGitOperation',
    dirty: 'ui.commitMessageEditText.commitOrStashYourChangesFirstThe',
    'not-on-branch': 'ui.commitMessageEditText.thisCommitIsNotOnTheCurrent',
    merge: 'ui.commitMessageEditText.theRangeThroughHeadContainsAMerge',
    published: 'ui.commitMessageEditText.thisCommitHasAlreadyBeenPublishedAnd',
    referenced: 'ui.commitMessageEditText.anotherBranchTagOrStashReferencesThis',
    worktree: 'ui.commitMessageEditText.anotherWorktreeUsesThisRange',
    incomplete: 'ui.commitMessageEditText.safeEditingIsNotSupportedForThis',
  };
  return t(messages[reason]);
}

export function commitEditPhaseText(phase: CommitMessageEditPhase, t: CatalogTranslateFn) {
  const messages: Record<CommitMessageEditPhase, string> = {
    checking: 'ui.commitMessageEditText.checkingRepository',
    remotes: 'ui.commitMessageEditText.checkingRemotePublicationStatus',
    rewriting: 'ui.commitMessageEditText.rewritingCommitMessageSafely',
    verifying: 'ui.commitMessageEditText.comparingContentsAndHistory',
    publishing: 'ui.commitMessageEditText.applyingVerifiedHistory',
    cleanup: 'ui.commitMessageEditText.cleaningUpTemporaryWorktree',
  };
  return t(messages[phase]);
}

export function commitEditErrorText(message: string, t: CatalogTranslateFn, cancelled = false, block?: CommitMessageEditBlockContext) {
  if (cancelled) return t('ui.commitMessageEditText.operationCancelledYourDraftHasBeenKept');
  if (block) return [commitEditBlockText(block.reason, t), block.detail].filter(Boolean).join(' ');
  return message;
}
