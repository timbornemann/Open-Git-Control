import { formatTranslated } from '@/shared/formatTranslated';
import { useCachedResult } from '@/data/resourceHooks';
import { resourceKey, withReadPriority } from '@/data/clientCache';
import type { IpcResult } from '@/types/ipc';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import { buildAddRemoteDialog, buildRemoveRemoteDialog, buildRenameRemoteDialog, buildSetRemoteUrlDialog } from './repositoryDomainDialogs';
import type { RepositoryRemote } from './repositoryDomainTypes';
import type { RunGitCommandOptions } from '@/app/state/contracts';

type Params = {
  activeRepo: string | null;
  refreshTrigger: number;
  language: AppLanguage;
  runGitCommand: (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setInputDialog: Dispatch<SetStateAction<InputDialogState | null>>;
};

export const parseRepositoryRemotes = (rawRemoteOutput: string): { hasOrigin: boolean; remotes: RepositoryRemote[] } => {
  const lines = rawRemoteOutput
    .split('\n')
    .map((line) => line.replace(/\r$/, ''))
    .filter(Boolean);
  const remotesByName = new Map<string, RepositoryRemote & { kind: 'fetch' | 'push' | null }>();

  for (const line of lines) {
    // `git remote -v` separates the remote name from its URL with whitespace,
    // but the URL itself may be a local path containing spaces. Parse the
    // trailing `(fetch)` / `(push)` marker from the right instead of splitting
    // the whole line on whitespace.
    const verboseMatch = line.match(/^\s*(\S+)\s+(.+?)\s+\((fetch|push)\)\s*$/);
    const fallbackMatch = verboseMatch ? null : line.match(/^\s*(\S+)\s+(.+?)\s*$/);
    const name = verboseMatch?.[1] || fallbackMatch?.[1] || '';
    const url = verboseMatch?.[2] || fallbackMatch?.[2] || '';
    const kind = (verboseMatch?.[3] as 'fetch' | 'push' | undefined) || null;
    if (!name || !url) continue;

    const existing = remotesByName.get(name);
    // The sidebar has one URL slot per remote. Prefer the fetch URL when Git
    // has a separate push URL, independent of the order emitted by Git.
    if (!existing || (kind === 'fetch' && existing.kind !== 'fetch')) {
      remotesByName.set(name, { name, url, kind });
    }
  }

  const remotes = [...remotesByName.values()].map(({ name, url }) => ({ name, url }));

  return {
    // Exact match: a remote literally named "origin". `startsWith` would
    // misclassify unrelated remotes such as "origin2" as origin.
    hasOrigin: remotes.some((remote) => remote.name === 'origin'),
    remotes,
  };
};

export const useRepositoryRemotes = ({ activeRepo, refreshTrigger, language, runGitCommand, setConfirmDialog, setInputDialog }: Params) => {
  const [loadedRemotes, setRemotes] = useState<RepositoryRemote[]>([]);
  const [loadedHasOrigin, setHasRemoteOrigin] = useState<boolean | null>(null);
  const [loadedRepoPath, setRemotesRepositoryPath] = useState<string | null>(null);
  const cached = useCachedResult<IpcResult<string>>(resourceKey('git', 'runGitCommandForRepo', [activeRepo, 'remote', '-v']));
  const preview = useMemo(() => (cached.data?.success ? parseRepositoryRemotes(cached.data.data) : null), [cached.data]);
  const remotes = preview?.remotes || loadedRemotes;
  const hasRemoteOrigin = preview?.hasOrigin ?? loadedHasOrigin;
  const remotesRepositoryPath = preview ? activeRepo : loadedRepoPath;
  const { t, tr } = useLanguageTranslations(language);
  const activeRepoRef = useRef(activeRepo);

  useLayoutEffect(() => {
    activeRepoRef.current = activeRepo;
    setHasRemoteOrigin(null);
    setRemotes([]);
    setRemotesRepositoryPath(null);
  }, [activeRepo]);

  const runRemoteMutation = useCallback(
    async (repoAtDialogOpen: string | null, args: string[], successMsg: string) => {
      // A dialog can be confirmed after the user switched repositories. Do not
      // retarget a destructive remote mutation to the new active repository.
      if (!repoAtDialogOpen || activeRepoRef.current !== repoAtDialogOpen) return false;
      return runGitCommand(args, successMsg, undefined, { expectedRepoPath: repoAtDialogOpen });
    },
    [runGitCommand],
  );

  useEffect(() => {
    if (!activeRepo || !gitClient.isAvailable()) {
      setHasRemoteOrigin(null);
      setRemotes([]);
      setRemotesRepositoryPath(null);
      return;
    }

    let cancelled = false;
    const checkRemote = async () => {
      try {
        const result = await withReadPriority(() => gitClient.runGitCommandForRepo(activeRepo, 'remote', '-v'), 'repository');
        if (cancelled) return;
        if (!result.success) return;

        const rawRemoteOutput = String(result.data || '');
        if (!rawRemoteOutput.trim()) {
          setHasRemoteOrigin(false);
          setRemotes([]);
          setRemotesRepositoryPath(activeRepo);
          return;
        }

        const parsed = parseRepositoryRemotes(rawRemoteOutput);
        setHasRemoteOrigin(parsed.hasOrigin);
        setRemotes(parsed.remotes);
        setRemotesRepositoryPath(activeRepo);
      } catch {
        // Keep the last known remote configuration during transient refresh failures.
      }
    };

    checkRemote();
    return () => {
      cancelled = true;
    };
  }, [activeRepo, refreshTrigger]);

  const handleAddRemote = async () => {
    const repoAtDialogOpen = activeRepo;
    setInputDialog(
      buildAddRemoteDialog({
        activeRepo,
        t,
        tr,
        onAdd: async (name, url) => {
          await runRemoteMutation(
            repoAtDialogOpen,
            gitClient.buildAddRemoteArgs(name, url),
            formatTranslated(tr, 'Remote "{0}" hinzugefügt.', 'Added remote "{0}".', name),
          );
        },
      }),
    );
  };

  const handleRemoveRemote = async (remoteName: string) => {
    const repoAtDialogOpen = activeRepo;
    setConfirmDialog(
      buildRemoveRemoteDialog({
        activeRepo,
        remoteName,
        t,
        tr,
        onRemove: async () => {
          await runRemoteMutation(
            repoAtDialogOpen,
            gitClient.buildRemoveRemoteArgs(remoteName),
            formatTranslated(tr, 'Remote "{0}" entfernt.', 'Removed remote "{0}".', remoteName),
          );
        },
      }),
    );
  };

  const handleRenameRemote = async (remoteName: string) => {
    const repoAtDialogOpen = activeRepo;
    setInputDialog(
      buildRenameRemoteDialog({
        remoteName,
        t,
        tr,
        onRename: async (newName) => {
          await runRemoteMutation(
            repoAtDialogOpen,
            gitClient.buildRenameRemoteArgs(remoteName, newName),
            formatTranslated(tr, 'Remote umbenannt: "{0}" -> "{1}".', 'Renamed remote: "{0}" -> "{1}".', remoteName, newName),
          );
        },
      }),
    );
  };

  const handleSetRemoteUrl = async (remoteName: string, currentUrl: string) => {
    const repoAtDialogOpen = activeRepo;
    setInputDialog(
      buildSetRemoteUrlDialog({
        remoteName,
        currentUrl,
        t,
        tr,
        onSetUrl: async (url) => {
          await runRemoteMutation(
            repoAtDialogOpen,
            gitClient.buildSetRemoteUrlArgs(remoteName, url),
            formatTranslated(tr, 'URL für "{0}" aktualisiert.', 'Updated URL for "{0}".', remoteName),
          );
        },
      }),
    );
  };

  // Tri-state: null while remotes have not been loaded yet, then whether the
  // repository has any remote at all (regardless of its name).
  // Do not let remote data from a previous repository enable an automatic
  // fetch while the newly selected repository is still being inspected.
  const hasAnyRemote = remotesRepositoryPath === activeRepo && hasRemoteOrigin !== null ? remotes.length > 0 : null;

  return {
    remotes,
    setRemotes,
    hasRemoteOrigin,
    hasAnyRemote,
    setHasRemoteOrigin,
    handleAddRemote,
    handleRemoveRemote,
    handleRenameRemote,
    handleSetRemoteUrl,
  };
};
