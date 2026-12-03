import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import type { CatalogTranslateFn } from '@/i18n';
import type { ToastMessage } from '@/types/git';
import type { GraphLayout, GraphNode } from '@/utils/graphLayout';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { copyTextToClipboard } from '@/utils/clipboard';
import { isFullGitObjectId } from '@/utils/gitObjectId';
import type { MenuAction } from './CommitContextMenu';

type BuildCommitHistoryMenuActionsParams = {
  repoPath: string | null;
  node: GraphNode;
  layout: GraphLayout | null;
  reachableFromHead: Set<string>;
  runGitAction: (args: string[], successMsg: string) => Promise<void> | void;
  setConfirmDialog: (value: ConfirmDialogState | null) => void;
  setInputDialog: (value: InputDialogState | null) => void;
  setToast: (toast: ToastMessage | null) => void;
  refreshCommits: () => Promise<void> | void;
  refreshWorkingTreeStatus: () => Promise<void> | void;
  t: CatalogTranslateFn;
};

export const buildCommitHistoryMenuActions = ({
  repoPath,
  node,
  layout,
  reachableFromHead,
  runGitAction,
  setConfirmDialog,
  setInputDialog,
  setToast,
  refreshCommits,
  refreshWorkingTreeStatus,
  t,
}: BuildCommitHistoryMenuActionsParams): MenuAction[] => {
  const hash = node.commit.hash;
  const shortHash = node.commit.abbrevHash;
  const actions: MenuAction[] = [
    {
      label: '',
      icon: '',
      separator: true,
      action: () => {},
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.cherryPickShortHash', { shortHash }),
      description: t('ui.commitGraphHistoryMenuActions.appliesThisCommitSChangesAsA'),
      icon: t('ui.menuAbbreviations.cherryPick'),
      tutorialTarget: 'graph-cherry-pick',
      action: () =>
        runGitAction(gitClient.buildCherryPickCommitArgs(hash), t('ui.commitGraphHistoryMenuActions.successfullyCherryPickedShortHash', { shortHash })),
    },
    ...(node.isMerge
      ? []
      : [
          {
            label: t('ui.commitGraphHistoryMenuActions.revertShortHash', { shortHash }),
            description: t('ui.commitGraphHistoryMenuActions.createsANewCommitThatUndoesThis'),
            icon: t('ui.menuAbbreviations.revert'),
            tutorialTarget: 'graph-revert',
            action: () =>
              runGitAction(
                gitClient.buildRevertCommitArgs(hash, { noEdit: true }),
                t('ui.commitGraphHistoryMenuActions.successfullyRevertedShortHash', { shortHash }),
              ),
          },
        ]),
    {
      label: '',
      icon: '',
      separator: true,
      action: () => {},
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.resetSoftToShortHash', { shortHash }),
      description: t('ui.commitGraphHistoryMenuActions.movesYourBranchBackToThisCommit'),
      icon: t('ui.menuAbbreviations.resetSoft'),
      tutorialTarget: 'graph-reset-soft',
      action: () => {
        setConfirmDialog({
          variant: 'confirm',
          title: t('ui.commitGraphHistoryMenuActions.performSoftReset'),
          message: t('ui.commitGraphHistoryMenuActions.headWillMoveToThisCommitWhile'),
          contextItems: [
            { label: t('ui.commitGraphHistoryMenuActions.commit'), value: shortHash },
            { label: t('ui.commitGraphHistoryMenuActions.resetMode'), value: '--soft' },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphHistoryMenuActions.theLocalCommitHistoryWillBeMoved'),
          confirmLabel: t('ui.commitGraphHistoryMenuActions.softReset'),
          onConfirm: async () => {
            await runGitAction(
              gitClient.buildResetToCommitArgs('--soft', hash),
              t('ui.commitGraphHistoryMenuActions.successfullySoftResetToShortHash', { shortHash }),
            );
          },
        });
      },
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.resetMixedToShortHash', { shortHash }),
      description: t('ui.commitGraphHistoryMenuActions.movesYourBranchBackToThisCommitAnd'),
      icon: t('ui.menuAbbreviations.resetMixed'),
      tutorialTarget: 'graph-reset-mixed',
      action: () => {
        setConfirmDialog({
          variant: 'confirm',
          title: t('ui.commitGraphHistoryMenuActions.performMixedReset'),
          message: t('ui.commitGraphHistoryMenuActions.headWillMoveWhileChangesRemainUnstaged'),
          contextItems: [
            { label: t('ui.commitGraphHistoryMenuActions.commit'), value: shortHash },
            { label: t('ui.commitGraphHistoryMenuActions.resetMode'), value: '--mixed' },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphHistoryMenuActions.theIndexWillBeResetAndLocal'),
          confirmLabel: t('ui.commitGraphHistoryMenuActions.mixedReset'),
          onConfirm: async () => {
            await runGitAction(
              gitClient.buildResetToCommitArgs('--mixed', hash),
              t('ui.commitGraphHistoryMenuActions.successfullyMixedResetToShortHash', { shortHash }),
            );
          },
        });
      },
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.resetHardToShortHash', { shortHash }),
      description: t('ui.commitGraphHistoryMenuActions.resetsYourBranchAndTrackedFilesTo'),
      icon: t('ui.menuAbbreviations.resetHard'),
      tutorialTarget: 'graph-reset-hard',
      danger: true,
      action: () => {
        setConfirmDialog({
          variant: 'danger',
          title: t('ui.commitGraphHistoryMenuActions.performHardReset'),
          message: t('ui.commitGraphHistoryMenuActions.headTheIndexAndTheWorkingTree'),
          contextItems: [
            { label: t('ui.commitGraphHistoryMenuActions.commit'), value: shortHash },
            { label: t('ui.commitGraphHistoryMenuActions.resetMode'), value: '--hard' },
          ],
          irreversible: true,
          consequences: t('ui.commitGraphHistoryMenuActions.uncommittedLocalChangesWillBeLost'),
          confirmLabel: t('ui.commitGraphHistoryMenuActions.hardReset'),
          onConfirm: async () => {
            await runGitAction(
              gitClient.buildResetToCommitArgs('--hard', hash),
              t('ui.commitGraphHistoryMenuActions.successfullyHardResetToShortHash', { shortHash }),
            );
          },
        });
      },
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.interactiveRebaseThroughShortHash', { shortHash }),
      tutorialTarget: 'graph-interactive-rebase',
      description: t('ui.commitGraphHistoryMenuActions.letsYouReorderEditCombineOrRemove'),
      icon: t('ui.menuAbbreviations.interactiveRebase'),
      action: () => {
        if (!layout) return;

        const selectedNode = layout.nodes.find((candidate) => candidate.commit.hash === hash);
        if (!selectedNode) {
          setToast({ msg: t('ui.commitGraphHistoryMenuActions.theSelectedCommitCouldNotBeFound'), isError: true });
          return;
        }

        if (selectedNode.commit.parentHashes.length === 0) {
          setToast({ msg: t('ui.commitGraphHistoryMenuActions.theRootCommitCannotBeInteractivelyRebased'), isError: true });
          return;
        }

        const headPath = layout.nodes.filter((candidate) => reachableFromHead.has(candidate.commit.hash));
        const selectedIndex = headPath.findIndex((candidate) => candidate.commit.hash === hash);
        if (selectedIndex < 0) {
          setToast({ msg: t('ui.commitGraphHistoryMenuActions.theCommitIsNotOnTheCurrent'), isError: true });
          return;
        }

        const rangeNewestFirst = headPath.slice(0, selectedIndex + 1);
        if (rangeNewestFirst.some((candidate) => candidate.isMerge)) {
          setToast({
            msg: t('ui.commitGraphHistoryMenuActions.interactiveRebasesContainingMergeCommitsAreNot'),
            isError: true,
          });
          return;
        }

        const rangeOldestFirst = [...rangeNewestFirst].reverse();
        const defaultTodo = rangeOldestFirst.map((candidate) => `pick ${candidate.commit.hash} ${candidate.commit.subject}`).join('\n');

        const baseHash = selectedNode.commit.parentHashes[0];

        setInputDialog({
          title: t('ui.commitGraphHistoryMenuActions.startInteractiveRebase'),
          message: t('ui.commitGraphHistoryMenuActions.editTheRebaseTodoListPickReword'),
          fields: [
            {
              id: 'todo',
              label: t('ui.commitGraphHistoryMenuActions.rebaseTodo'),
              defaultValue: defaultTodo,
              required: true,
              multiline: true,
              helperText: t('ui.commitGraphHistoryMenuActions.oneLinePerCommitEGPick'),
            },
          ],
          contextItems: [
            { label: t('ui.commitGraphHistoryMenuActions.base'), value: baseHash.slice(0, 8) },
            { label: t('ui.commitGraphHistoryMenuActions.commitCount'), value: String(rangeOldestFirst.length) },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphHistoryMenuActions.commitsWillBeRewrittenLocallyIfConflicts'),
          confirmLabel: t('ui.commitGraphHistoryMenuActions.startRebase'),
          onSubmit: async (values) => {
            const lines = (values.todo || '')
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean);

            if (lines.length === 0 || !gitClient.isAvailable()) return;

            if (!repoPath) return;
            const result = await gitClient.startInteractiveRebase(baseHash, lines, repoPath);
            // A conflict can move HEAD and change the index before Git stops.
            refreshCommits();
            refreshWorkingTreeStatus();
            if (!result.success) {
              setToast(gitErrorToast(result, t('ui.commitGraphHistoryMenuActions.interactiveRebaseFailed')));
              return;
            }

            setToast({ msg: t('ui.commitGraphHistoryMenuActions.interactiveRebaseStarted'), isError: false });
          },
        });
      },
    },
    {
      label: '',
      icon: '',
      separator: true,
      action: () => {},
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.copyCommitHash'),
      description: t('ui.commitGraphHistoryMenuActions.copiesTheFullUniqueIdentifierOfThis'),
      icon: t('ui.menuAbbreviations.commitId'),
      action: async () => {
        const copied = await copyTextToClipboard(hash);
        setToast({
          msg: copied ? t('ui.commitGraphHistoryMenuActions.hashCopied') : t('ui.commitGraphHistoryMenuActions.couldNotCopyTheCommitHash'),
          isError: !copied,
        });
      },
    },
    {
      label: t('ui.commitGraphHistoryMenuActions.copyCommitInformation'),
      description: t('ui.commitGraphHistoryMenuActions.copiesTheHashFullCommitMessageDate'),
      icon: t('ui.menuAbbreviations.commitInfo'),
      action: async () => {
        const failureMessage = t('ui.commitGraphHistoryMenuActions.couldNotCopyTheCommitInformation');
        if (!repoPath || !isFullGitObjectId(hash)) {
          setToast({ msg: failureMessage, isError: true });
          return;
        }
        try {
          const result = await gitClient.runGitCommandForRepo(repoPath, 'show', '-s', '--format=%B', hash);
          if (!result.success) throw new Error(result.error);
          const text = [
            t('ui.commitGraphHistoryMenuActions.copiedHash', { hash }),
            t('ui.common.labelValue', { label: t('ui.commitGraphHistoryMenuActions.author'), value: node.commit.author }),
            t('ui.common.labelValue', { label: t('ui.commitGraphHistoryMenuActions.date'), value: node.commit.date }),
            '',
            result.data,
          ].join('\n');
          const copied = await copyTextToClipboard(text);
          setToast({
            msg: copied ? t('ui.commitGraphHistoryMenuActions.commitInformationCopied') : failureMessage,
            isError: !copied,
          });
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error);
          setToast({ msg: detail ? `${failureMessage} ${detail}` : failureMessage, isError: true });
        }
      },
    },
  ];

  if (node.isMerge) {
    actions.splice(2, 0, {
      label: t('ui.commitGraphHistoryMenuActions.revertMergeShortHash', { shortHash }),
      description: t('ui.commitGraphHistoryMenuActions.createsANewCommitThatUndoesThe'),
      icon: t('ui.menuAbbreviations.revertMerge'),
      tutorialTarget: 'graph-revert-merge',
      action: () => {
        setConfirmDialog({
          variant: 'confirm',
          title: t('ui.commitGraphHistoryMenuActions.revertMergeCommit'),
          message: t('ui.commitGraphHistoryMenuActions.theMergeCommitWillBeRevertedUsing'),
          contextItems: [
            { label: t('ui.commitGraphHistoryMenuActions.mergeCommit'), value: shortHash },
            { label: t('ui.commitGraphHistoryMenuActions.parent'), value: '1' },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphHistoryMenuActions.aNewRevertCommitWillBeCreated'),
          confirmLabel: t('ui.commitGraphHistoryMenuActions.revertMerge'),
          onConfirm: async () => {
            await runGitAction(
              gitClient.buildRevertCommitArgs(hash, { mainline: 1, noEdit: true }),
              t('ui.commitGraphHistoryMenuActions.successfullyRevertedMergeShortHash', { shortHash }),
            );
          },
        });
      },
    });
  }

  return actions;
};
