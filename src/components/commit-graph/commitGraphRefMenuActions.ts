import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import type { CatalogTranslateFn } from '@/i18n';
import { gitClient, type GitCommandArgs } from '@/services/gitClient';
import type { BranchInfo } from '@/types/git';
import type { GraphNode } from '@/utils/graphLayout';
import { mergeTargetFromDecoratedRef, parseRemoteBranchRef } from '@/utils/gitParsing';
import { validateBranchName } from '@/utils/gitRefValidation';
import type { MenuAction } from './CommitContextMenu';
import { sortRefs } from './commitGraphRefs';

type BuildCommitRefMenuActionsParams = {
  node: GraphNode;
  branches: BranchInfo[];
  currentBranch: string;
  runGitAction: (args: string[], successMsg: string) => Promise<void> | void;
  setConfirmDialog: (value: ConfirmDialogState | null) => void;
  setInputDialog: (value: InputDialogState | null) => void;
  t: CatalogTranslateFn;
};

const getBranchNameValidationMessage = (value: string, t: CatalogTranslateFn) => {
  const errorCode = validateBranchName(value);
  if (!errorCode) return null;

  if (errorCode === 'contains-space') {
    return t('commitGraph.refMenu.branchNameNoSpaces');
  }

  return t('commitGraph.refMenu.invalidBranchName');
};

export const buildCommitRefMenuActions = ({
  node,
  branches,
  currentBranch,
  runGitAction,
  setConfirmDialog,
  setInputDialog,
  t,
}: BuildCommitRefMenuActionsParams): MenuAction[] => {
  const hash = node.commit.hash;
  const shortHash = node.commit.abbrevHash;
  const localBranchNames = new Set(branches.filter((branch) => branch.scope === 'local').map((branch) => branch.name));
  const checkoutCandidates: { label: string; args: GitCommandArgs; successMessage: string }[] = [];
  const seenCheckoutTargets = new Set<string>();

  for (const ref of sortRefs(node.commit.refs, localBranchNames)) {
    const mergeTarget = mergeTargetFromDecoratedRef(ref);
    if (!mergeTarget) continue;
    const normalizedTarget = mergeTarget.trim();
    if (!normalizedTarget) continue;
    if (normalizedTarget === currentBranch) continue;
    if (normalizedTarget.endsWith('/HEAD')) continue;

    if (localBranchNames.has(normalizedTarget)) {
      const localKey = `local:${normalizedTarget}`;
      if (seenCheckoutTargets.has(localKey)) continue;
      seenCheckoutTargets.add(localKey);
      checkoutCandidates.push({
        label: normalizedTarget,
        args: gitClient.buildCheckoutBranchArgs(normalizedTarget),
        successMessage: t('ui.commitGraphRefMenuActions.checkedOutBranchNormalizedTarget', { normalizedTarget }),
      });
      continue;
    }

    const parsedRemote = parseRemoteBranchRef(normalizedTarget);
    if (parsedRemote) {
      if (localBranchNames.has(parsedRemote.localBranchName)) {
        const localKey = `local:${parsedRemote.localBranchName}`;
        if (!seenCheckoutTargets.has(localKey)) {
          seenCheckoutTargets.add(localKey);
          checkoutCandidates.push({
            label: parsedRemote.localBranchName,
            args: gitClient.buildCheckoutBranchArgs(parsedRemote.localBranchName),
            successMessage: t('ui.commitGraphRefMenuActions.checkedOutBranchLocalBranchName', { localBranchName: parsedRemote.localBranchName }),
          });
        }
        continue;
      }

      const remoteKey = `remote:${parsedRemote.remoteRef}`;
      if (seenCheckoutTargets.has(remoteKey)) continue;
      seenCheckoutTargets.add(remoteKey);
      checkoutCandidates.push({
        label: parsedRemote.remoteRef,
        args: gitClient.buildCheckoutRemoteBranchArgs(parsedRemote.remoteRef),
        successMessage: t('ui.commitGraphRefMenuActions.checkedOutTrackingBranchLocalBranchNameFromRemoteRef', {
          localBranchName: parsedRemote.localBranchName,
          remoteRef: parsedRemote.remoteRef,
        }),
      });
      continue;
    }

    const localKey = `local:${normalizedTarget}`;
    if (seenCheckoutTargets.has(localKey)) continue;
    seenCheckoutTargets.add(localKey);
    checkoutCandidates.push({
      label: normalizedTarget,
      args: gitClient.buildCheckoutBranchArgs(normalizedTarget),
      successMessage: t('ui.commitGraphRefMenuActions.checkedOutBranchNormalizedTarget', { normalizedTarget }),
    });
  }

  const checkoutRefActions: MenuAction[] = checkoutCandidates.map((candidate) => ({
    label: t('ui.commitGraphRefMenuActions.checkOutBranchLabel', { label: candidate.label }),
    description: candidate.args.includes('--track')
      ? t('ui.commitGraphRefMenuActions.createsAndSwitchesToALocalBranch')
      : t('ui.commitGraphRefMenuActions.switchesToThisLocalBranchAndIts'),
    icon: t('ui.menuAbbreviations.checkoutBranch'),
    action: () => {
      void runGitAction(candidate.args, candidate.successMessage);
    },
  }));

  return [
    ...checkoutRefActions,
    {
      label: t('ui.commitGraphRefMenuActions.createNewBranchFromShortHash', { shortHash }),
      description: t('ui.commitGraphRefMenuActions.createsANewBranchAtThisCommit'),
      icon: t('ui.menuAbbreviations.newBranch'),
      action: () => {
        const suggested = `checkout-${shortHash}`;
        setInputDialog({
          title: t('ui.commitGraphRefMenuActions.checkOutBranchFromCommit'),
          message: t('ui.commitGraphRefMenuActions.aNewBranchWillBeCreatedFrom'),
          fields: [
            {
              id: 'name',
              label: t('ui.commitGraphRefMenuActions.newBranchName'),
              defaultValue: suggested,
              required: true,
              validate: (value) => getBranchNameValidationMessage(value.trim(), t),
            },
          ],
          contextItems: [
            { label: t('ui.commitGraphRefMenuActions.commit'), value: shortHash },
            { label: t('ui.commitGraphRefMenuActions.action'), value: 'checkout -b <name> <commit>' },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphRefMenuActions.youWillSwitchToTheNewBranch'),
          confirmLabel: t('ui.commitGraphRefMenuActions.createBranch'),
          onSubmit: async (values) => {
            const name = (values.name || '').trim();
            if (!name) return;
            await runGitAction(
              gitClient.buildCreateBranchArgs(name, hash),
              t('ui.commitGraphRefMenuActions.checkedOutBranchNameFromShortHash', { name, shortHash }),
            );
          },
        });
      },
    },
    {
      label: t('ui.commitGraphRefMenuActions.checkOutCommitOnlyDetachedHead'),
      description: t('ui.commitGraphRefMenuActions.checksOutThisCommitWithoutAnActive'),
      icon: '!',
      action: () => {
        setConfirmDialog({
          variant: 'confirm',
          title: t('ui.commitGraphRefMenuActions.enterDetachedHeadState'),
          message: t('ui.commitGraphRefMenuActions.youWillCheckOutTheCommitDirectly'),
          contextItems: [
            { label: t('ui.commitGraphRefMenuActions.commit'), value: shortHash },
            { label: t('ui.commitGraphRefMenuActions.mode'), value: t('ui.mergeBranchMenu.detachedHead') },
          ],
          irreversible: false,
          consequences: t('ui.commitGraphRefMenuActions.newCommitsMayBeHarderToFind'),
          confirmLabel: t('ui.commitGraphRefMenuActions.checkOutAnyway'),
          onConfirm: async () => {
            await runGitAction(
              gitClient.buildCheckoutRefArgs(hash),
              t('ui.commitGraphRefMenuActions.successfullyCheckedOutShortHashDetachedHead', { shortHash }),
            );
          },
        });
      },
    },
    {
      label: t('ui.commitGraphRefMenuActions.createNewBranch'),
      description: t('ui.commitGraphRefMenuActions.createsANewBranchAtThisCommit'),
      icon: t('ui.menuAbbreviations.branch'),
      action: () => {
        setInputDialog({
          title: t('ui.commitGraphRefMenuActions.createNewBranch2'),
          message: t('ui.commitGraphRefMenuActions.theNewBranchWillPointToThe'),
          fields: [
            {
              id: 'name',
              label: t('ui.commitGraphRefMenuActions.branchName'),
              required: true,
              validate: (value) => getBranchNameValidationMessage(value.trim(), t),
            },
          ],
          contextItems: [{ label: t('ui.commitGraphRefMenuActions.commit'), value: shortHash }],
          irreversible: false,
          consequences: t('ui.commitGraphRefMenuActions.theBranchWillBeCreatedAndChecked'),
          confirmLabel: t('ui.commitGraphRefMenuActions.createBranch'),
          onSubmit: async (values) => {
            const name = (values.name || '').trim();
            if (!name) return;
            await runGitAction(gitClient.buildCreateBranchArgs(name, hash), t('ui.commitGraphRefMenuActions.createdBranchName', { name }));
          },
        });
      },
    },
    {
      label: t('ui.commitGraphRefMenuActions.createTag'),
      description: t('ui.commitGraphRefMenuActions.marksThisCommitWithANameSuch'),
      icon: t('ui.menuAbbreviations.tag'),
      action: () => {
        setInputDialog({
          title: t('ui.commitGraphRefMenuActions.createTagOnCommit'),
          message: t('ui.commitGraphRefMenuActions.createALightweightOrAnnotatedTag'),
          fields: [
            {
              id: 'name',
              label: t('ui.commitGraphRefMenuActions.tagName'),
              required: true,
              placeholder: t('ui.commitGraphRefMenuActions.v123'),
            },
            {
              id: 'message',
              label: t('ui.commitGraphRefMenuActions.tagMessageOptional'),
              placeholder: t('ui.commitGraphRefMenuActions.leaveEmptyForALightweightTag'),
            },
          ],
          contextItems: [{ label: t('ui.commitGraphRefMenuActions.commit'), value: shortHash }],
          irreversible: false,
          consequences: t('ui.commitGraphRefMenuActions.theTagMarksThisCommitLocallyPushing'),
          confirmLabel: t('ui.commitGraphRefMenuActions.createTag2'),
          onSubmit: async (values) => {
            const name = (values.name || '').trim();
            if (!name) return;
            const msg = (values.message || '').trim();
            if (msg) {
              await runGitAction(
                gitClient.buildCreateTagArgs(name, { message: msg, target: hash }),
                t('ui.commitGraphRefMenuActions.createdTagName', { name }),
              );
            } else {
              await runGitAction(gitClient.buildCreateTagArgs(name, { target: hash }), t('ui.commitGraphRefMenuActions.createdTagName', { name }));
            }
          },
        });
      },
    },
  ];
};
