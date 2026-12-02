import { formatTranslated } from '@/shared/formatTranslated';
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
import type { BranchContextMenuState, ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import { buildDeleteBranchDialog, buildForceDeleteBranchDialog, buildRenameBranchDialog } from './repositoryDomainDialogs';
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
  const { t, tr } = useLanguageTranslations(language);

  const handleMergeBranch = useRepositoryMergeActions({ activeRepo, currentBranch, branches, runGitCommand, setConfirmDialog, setGitActionToast, tr });

  useLayoutEffect(() => {
    activeRepoRef.current = activeRepo;
    setBranches([]);
    setCurrentBranch('');
    setIsCreatingBranch(false);
    setBranchContextMenu(null);
    setProtectedBranchNames(new Set(PRIMARY_BRANCH_NAMES));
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
    const created = await runGitCommand(
      gitClient.buildCreateBranchArgs(name),
      formatTranslated(tr, 'Branch "{0}" erstellt.', 'Created branch "{0}".', name),
      undefined,
      {
        expectedRepoPath: repoAtStart,
      },
    );
    if (!created || activeRepoRef.current !== repoAtStart) return;
    try {
      const snapshot = await transferClient.request('getRemotes', { repoPath: repoAtStart });
      if (activeRepoRef.current !== repoAtStart) return;
      if (snapshot.remotes.length)
        setConfirmDialog({
          variant: 'confirm',
          title: tr('Branch veröffentlichen', 'Publish branch'),
          message: formatTranslated(tr, 'Branch „{0}“ wurde lokal erstellt. Jetzt veröffentlichen?', 'Branch "{0}" was created locally. Publish it now?', name),
          contextItems: [{ label: 'Branch', value: name }],
          irreversible: false,
          consequences: tr(
            'Die Push-Ziele folgen der Remote-Konfiguration. Der Upstream bleibt unverändert.',
            'Push targets follow the remote configuration. Upstream tracking stays unchanged.',
          ),
          confirmLabel: tr('Branch veröffentlichen', 'Publish branch'),
          onConfirm: () => {
            if (activeRepoRef.current !== repoAtStart) return;
            requestRemoteTransfer({ repoPath: repoAtStart, mode: 'push', destinationBranch: name, expectedBranch: name });
          },
        });
    } catch {
      // The local branch remains usable; publication can be opened from Push.
    }
  };

  const handleDeleteBranch = async (branchName: string) => {
    const repoAtStart = activeRepo;
    if (!repoAtStart) return;
    const protectedMessage = formatTranslated(
      tr,
      'Der Hauptbranch „{0}“ ist vor dem lokalen Löschen geschützt.',
      'The primary branch "{0}" is protected from local deletion.',
      branchName,
    );
    if (isPrimaryBranchName(branchName) || protectedBranchNames.has(branchName)) {
      setGitActionToast({ msg: protectedMessage, isError: false });
      return;
    }
    setConfirmDialog(
      buildDeleteBranchDialog({
        branchName,
        currentBranch,
        t,
        tr,
        onDelete: async () => {
          if (!gitClient.isAvailable() || activeRepoRef.current !== repoAtStart) return;
          const deleteArgs = gitClient.buildDeleteBranchArgs(branchName);
          const [command, ...rest] = deleteArgs;
          const result = await gitClient.runGitCommandForRepo(repoAtStart, command, ...rest);
          if (activeRepoRef.current !== repoAtStart) return;
          if (result.success) {
            setGitActionToast({
              msg: formatTranslated(tr, 'Branch "{0}" gelöscht.', 'Deleted branch "{0}".', branchName),
              isError: false,
            });
            triggerRefresh();
            return;
          }

          if (result.error.includes(PROTECTED_BRANCH_ERROR)) {
            setGitActionToast({ msg: protectedMessage, isError: false });
            triggerRefresh();
            return;
          }

          if (isNotFullyMergedBranchDeleteError(result.error)) {
            setConfirmDialog(
              buildForceDeleteBranchDialog({
                branchName,
                t,
                tr,
                onForceDelete: async () => {
                  await runGitCommand(
                    gitClient.buildDeleteBranchArgs(branchName, { force: true }),
                    formatTranslated(tr, 'Branch "{0}" force-gelöscht.', 'Force-deleted branch "{0}".', branchName),
                    undefined,
                    { expectedRepoPath: repoAtStart },
                  );
                },
              }),
            );
            return;
          }

          setGitActionToast({
            msg:
              compactGitError(result.error) || formatTranslated(tr, 'Branch "{0}" konnte nicht gelöscht werden.', 'Could not delete branch "{0}".', branchName),
            isError: true,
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
        tr,
        onRename: async (newName) => {
          await runGitCommand(
            gitClient.buildRenameBranchArgs(oldName, newName),
            formatTranslated(tr, 'Branch umbenannt: "{0}" -> "{1}".', 'Renamed branch: "{0}" -> "{1}".', oldName, newName),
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
