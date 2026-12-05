import { useCachedResult } from '@/data/resourceHooks';
import { resourceKey, withReadPriority } from '@/data/clientCache';
import type { IpcResult } from '@/types/ipc';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from 'react';
import { gitHistoryVersion, subscribeGitHistoryRefresh } from '@/data/gitHistoryRefresh';
import type { BranchInfo } from '@/types/git';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { validateBranchName } from '@/utils/gitRefValidation';
import { compactGitError, isNotFullyMergedBranchDeleteError } from '@/utils/gitPushRecovery';
import { gitClient } from '@/services/gitClient';
import { getLocalBranchWorktree } from '@/services/branchCleanupClient';
import type { BranchContextMenuState, ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import { buildDeleteBranchDialog, buildForceDeleteBranchDialog, buildOccupiedBranchDialog, buildRenameBranchDialog } from './repositoryDomainDialogs';
import { useRepositoryMergeActions } from './useRepositoryMergeActions';
import type { GitActionToast } from './repositoryDomainTypes';
import type { RunGitCommandOptions } from '@/app/state/contracts';
import { transferClient } from '@/services/hostingClient';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';
import { PRIMARY_BRANCH_NAMES, PROTECTED_BRANCH_ERROR, isPrimaryBranchName } from '@/shared/git/branchProtection';

type Params = {
  activeRepo: string | null;
  refreshTrigger: number;
  hasRemoteOrigin: boolean | null;
  language: AppLanguage;
  setGitActionToast: (toast: GitActionToast) => void;
  runGitCommand: (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;
  triggerRefresh: () => void;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setInputDialog: Dispatch<SetStateAction<InputDialogState | null>>;
};

export const useRepositoryBranches = ({
  activeRepo,
  refreshTrigger,
  language,
  setGitActionToast,
  runGitCommand,
  triggerRefresh,
  setConfirmDialog,
  setInputDialog,
}: Params) => {
  const historyVersion = useSyncExternalStore(subscribeGitHistoryRefresh, () => gitHistoryVersion(activeRepo || ''));
  const [loadedBranches, setBranches] = useState<BranchInfo[]>([]);
  const [protectedBranchNames, setProtectedBranchNames] = useState<ReadonlySet<string>>(() => new Set(PRIMARY_BRANCH_NAMES));
  const activeRepoRef = useRef(activeRepo);
  const deleteRequest = useRef<symbol | null>(null);
  const [loadedCurrentBranch, setCurrentBranch] = useState('');
  const cached = useCachedResult<IpcResult<string>>(resourceKey('git', 'runGitCommandForRepo', [activeRepo, 'branch', '-a']));
  const listedBranches = useMemo<BranchInfo[]>(
    () =>
      cached.data?.success
        ? cached.data.data
            .split('\n')
            .filter((line) => line.trim() && !line.includes(' -> '))
            .map((line) => {
              const name = line.replace(/^[*+]\s*/, '').trim();
              return { name, isHead: line.startsWith('*'), scope: name.startsWith('remotes/') ? 'remote' : 'local' };
            })
        : loadedBranches,
    [cached.data, loadedBranches],
  );
  const branches = useMemo(
    () => listedBranches.map((branch) => (branch.scope === 'local' && protectedBranchNames.has(branch.name) ? { ...branch, isProtected: true } : branch)),
    [listedBranches, protectedBranchNames],
  );
  const cachedHead = branches.find((branch) => branch.isHead)?.name || '';
  const currentBranch = cached.data?.success ? (/^\((HEAD detached|no branch)/i.test(cachedHead) ? '' : cachedHead) : loadedCurrentBranch;
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);
  const [branchContextMenu, setBranchContextMenu] = useState<BranchContextMenuState>(null);
  const { t } = useLanguageTranslations(language);

  const handleMergeBranch = useRepositoryMergeActions({ activeRepo, currentBranch, branches, runGitCommand, setConfirmDialog, setGitActionToast, t });

  useLayoutEffect(() => {
    activeRepoRef.current = activeRepo;
    setBranches([]);
    setCurrentBranch('');
    setIsCreatingBranch(false);
    setBranchContextMenu(null);
    setProtectedBranchNames(new Set(PRIMARY_BRANCH_NAMES));
    return () => {
      deleteRequest.current = null;
    };
  }, [activeRepo]);

  useEffect(() => {
    if (!activeRepo || !gitClient.isAvailable()) {
      setBranches([]);
      setCurrentBranch('');
      return;
    }

    let cancelled = false;
    const fetchBranches = async () => {
      try {
        const [{ success, data }, protection] = await withReadPriority(
          () => Promise.all([gitClient.runGitCommandForRepo(activeRepo, 'branch', '-a'), gitClient.runGitCommandForRepo(activeRepo, 'protectedBranches')]),
          'visible',
        );
        if (cancelled) return;
        if (protection.success)
          setProtectedBranchNames(
            new Set([
              ...PRIMARY_BRANCH_NAMES,
              ...String(protection.data || '')
                .split('\n')
                .map((name) => name.trim())
                .filter(Boolean),
            ]),
          );
        if (!success || !data) return;

        const parsedBranches = data
          .split('\n')
          .filter((line: string) => line.trim().length > 0)
          .map((line: string): BranchInfo | null => {
            const isHead = line.startsWith('*');
            const name = line.replace(/^[*+]\s*/, '').trim();
            if (name.includes(' -> ')) return null;

            const scope: BranchInfo['scope'] = name.startsWith('remotes/') ? 'remote' : 'local';
            return { name, isHead, scope };
          })
          .filter((branch: BranchInfo | null): branch is BranchInfo => branch !== null);

        const headRaw = parsedBranches.find((branch) => branch.isHead)?.name ?? '';
        const head = /^\((HEAD detached|no branch)/i.test(headRaw) ? '' : headRaw;
        setCurrentBranch(head);
        setBranches(parsedBranches);
      } catch {
        // Keep the last known branch list during transient refresh failures.
      }
    };

    fetchBranches();
    return () => {
      cancelled = true;
    };
  }, [activeRepo, refreshTrigger, historyVersion]);

  useEffect(() => {
    if (!branchContextMenu) return;
    const close = () => setBranchContextMenu(null);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [branchContextMenu]);

  const handleCreateBranch = async (branchName: string) => {
    const repoAtStart = activeRepo;
    if (!repoAtStart) return;
    const name = branchName.trim();
    if (!name) return;
    if (validateBranchName(name)) {
      setGitActionToast({
        msg: t('generated.components.layout.hooks.userepositorydomain.invalid_branch_name_please_check_the_input_b2af4b45'),
        isError: true,
      });
      return;
    }

    setIsCreatingBranch(false);
    const created = await runGitCommand(gitClient.buildCreateBranchArgs(name), t('ui.useRepositoryBranches.createdBranchName', { name }), undefined, {
      expectedRepoPath: repoAtStart,
    });
    if (!created || activeRepoRef.current !== repoAtStart) return;
    try {
      const snapshot = await transferClient.request('getRemotes', { repoPath: repoAtStart });
      if (activeRepoRef.current !== repoAtStart) return;
      if (snapshot.remotes.length)
        setConfirmDialog({
          variant: 'confirm',
          title: t('ui.useRepositoryBranches.publishBranch'),
          message: t('ui.useRepositoryBranches.branchNameWasCreatedLocallyPublishIt', { name }),
          contextItems: [{ label: t('ui.useRepositoryBranches.branch'), value: name }],
          irreversible: false,
          consequences: t('ui.useRepositoryBranches.pushTargetsFollowTheRemoteConfigurationUpstream'),
          confirmLabel: t('ui.useRepositoryBranches.publishBranch'),
          onConfirm: () => {
            if (activeRepoRef.current !== repoAtStart) return;
            requestRemoteTransfer({ repoPath: repoAtStart, mode: 'push', destinationBranch: name, expectedBranch: name });
          },
        });
    } catch {
      // The local branch remains usable; publication can be opened from Push.
    }
  };

  const handleDeleteBranch = async (branchName: string, openWorktree: (path: string) => Promise<boolean>) => {
    const repoAtStart = activeRepo;
    if (!repoAtStart) return;
    const request = Symbol();
    deleteRequest.current = request;
    const isCurrent = () => deleteRequest.current === request && activeRepoRef.current === repoAtStart;
    const protectedMessage = t('ui.useRepositoryBranches.thePrimaryBranchBranchNameIsProtectedFrom', { branchName });
    if (isPrimaryBranchName(branchName) || protectedBranchNames.has(branchName)) {
      setGitActionToast({ msg: protectedMessage, isError: false });
      return;
    }
    const showWorktreeIfOccupied = async () => {
      const worktree = await getLocalBranchWorktree(repoAtStart, branchName).catch(() => null);
      if (!isCurrent()) return true;
      if (!worktree) return false;
      setConfirmDialog(
        buildOccupiedBranchDialog({
          branchName,
          path: worktree.path,
          t,
          onOpen: worktree.current
            ? undefined
            : async () => {
                if (!isCurrent()) return;
                try {
                  await openWorktree(worktree.path);
                } catch (error) {
                  if (isCurrent())
                    setGitActionToast({ msg: error instanceof Error ? error.message : t('ui.useWorkspaceDomain.couldNotOpenTheRepository'), isError: true });
                }
              },
        }),
      );
      return true;
    };
    if (await showWorktreeIfOccupied()) return;
    setConfirmDialog(
      buildDeleteBranchDialog({
        branchName,
        currentBranch,
        t,
        onDelete: async () => {
          if (!gitClient.isAvailable() || !isCurrent()) return;
          const deleteArgs = gitClient.buildDeleteBranchArgs(branchName);
          const [command, ...rest] = deleteArgs;
          const result = await gitClient.runGitCommandForRepo(repoAtStart, command, ...rest);
          if (!isCurrent()) return;
          if (result.success) {
            setGitActionToast({
              msg: t('ui.useRepositoryBranches.deletedBranchBranchName', { branchName }),
              isError: false,
            });
            triggerRefresh();
            return;
          }

          if (result.gitError ? result.gitError.kind === 'protected-branch' : result.error.includes(PROTECTED_BRANCH_ERROR)) {
            setGitActionToast({ msg: protectedMessage, isError: false });
            triggerRefresh();
            return;
          }

          if (await showWorktreeIfOccupied()) return;
          if (isNotFullyMergedBranchDeleteError(result.gitError?.output ?? result.error)) {
            setConfirmDialog(
              buildForceDeleteBranchDialog({
                branchName,
                t,
                onForceDelete: async () => {
                  if (!isCurrent() || (await showWorktreeIfOccupied())) return;
                  const deleted = await runGitCommand(
                    gitClient.buildDeleteBranchArgs(branchName, { force: true }),
                    t('ui.useRepositoryBranches.forceDeletedBranchBranchName', { branchName }),
                    undefined,
                    { expectedRepoPath: repoAtStart },
                  );
                  if (!deleted && isCurrent()) await showWorktreeIfOccupied();
                },
              }),
            );
            return;
          }

          setGitActionToast({
            msg: compactGitError(result.error) || t('ui.useRepositoryBranches.couldNotDeleteBranchBranchName', { branchName }),
            isError: true,
            gitError: result.gitError,
          });
        },
      }),
    );
  };

  const handleRenameBranch = async (oldName: string) => {
    const repoAtStart = activeRepo;
    if (!repoAtStart) return;
    setInputDialog(
      buildRenameBranchDialog({
        oldName,
        t,
        onRename: async (newName) => {
          await runGitCommand(
            gitClient.buildRenameBranchArgs(oldName, newName),
            t('ui.useRepositoryBranches.renamedBranchOldNameNewName', { oldName, newName }),
            undefined,
            { expectedRepoPath: repoAtStart },
          );
        },
      }),
    );
  };

  return {
    branches,
    setBranches,
    currentBranch,
    setCurrentBranch,
    isCreatingBranch,
    setIsCreatingBranch,
    branchContextMenu,
    setBranchContextMenu,
    handleCreateBranch,
    handleDeleteBranch,
    handleMergeBranch,
    handleRenameBranch,
  };
};
