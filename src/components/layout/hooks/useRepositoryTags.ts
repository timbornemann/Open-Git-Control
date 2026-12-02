import { formatTranslated } from '@/shared/formatTranslated';
import { useCachedResult } from '@/data/resourceHooks';
import { resourceKey, withReadPriority } from '@/data/clientCache';
import type { IpcResult } from '@/types/ipc';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useLanguageTranslations, type AppLanguage } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { isFullGitObjectId } from '@/utils/gitObjectId';
import { parseConflictingTagNames, remoteTagTrackingRefPrefix, TAG_REFERENCE_STATUS_FORMAT } from '@/utils/tagConflicts';
import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';
import { buildCreateTagDialog, buildDeleteTagDialog } from './repositoryDomainDialogs';
import type { GitActionToast } from './repositoryDomainTypes';
import type { RunGitCommandOptions } from '@/app/state/contracts';
import { requestRemoteTransfer } from '@/components/hosting/remoteTransferDialogState';
import { gitWorkflowCommands } from '../workflows/gitWorkflowCommands';
import { transferClient } from '@/services/hostingClient';
import { getBackgroundFetchRemote } from '@/utils/remoteTransferSelection';

type Params = {
  activeRepo: string | null;
  refreshTrigger: number;
  currentBranch: string;
  trackedRemoteName: string | null;
  language: AppLanguage;
  setGitActionToast: (toast: GitActionToast) => void;
  runGitCommand: (args: string[], successMsg: string, actionLabel?: string, options?: RunGitCommandOptions) => Promise<boolean>;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
  setInputDialog: Dispatch<SetStateAction<InputDialogState | null>>;
  onNavigateToCommit: (hash: string) => void;
};

const parseTags = (value: unknown): string[] =>
  String(value || '')
    .split('\n')
    .map((tag) => tag.trim())
    .filter(Boolean);

export const useRepositoryTags = ({
  activeRepo,
  refreshTrigger,
  currentBranch,
  trackedRemoteName,
  language,
  setGitActionToast,
  runGitCommand,
  setConfirmDialog,
  setInputDialog,
  onNavigateToCommit,
}: Params) => {
  const [loadedTags, setTags] = useState<string[]>([]);
  const cached = useCachedResult<IpcResult<string>>(resourceKey('git', 'runGitCommandForRepo', [activeRepo, 'tag', '-l', '--sort=-v:refname']));
  const tags = useMemo(() => (cached.data?.success ? parseTags(cached.data.data) : loadedTags), [cached.data, loadedTags]);
  const [tagConflicts, setTagConflicts] = useState<string[]>([]);
  const [tagRemoteName, setTagRemoteName] = useState<string | null>(null);
  const { t, tr } = useLanguageTranslations(language);
  const activeRepoRef = useRef<string | null>(activeRepo);

  useLayoutEffect(() => {
    activeRepoRef.current = activeRepo;
    setTags([]);
    setTagConflicts([]);
    setTagRemoteName(null);
  }, [activeRepo]);

  useEffect(() => {
    if (!activeRepo || !gitClient.isAvailable()) {
      setTags([]);
      setTagConflicts([]);
      setTagRemoteName(null);
      return;
    }

    let cancelled = false;
    const fetchTags = async () => {
      try {
        const preferences = await transferClient.request('getPreferences', { repoPath: activeRepo }).catch(() => null);
        if (cancelled) return;
        let source = trackedRemoteName;
        if (preferences?.selectionModes?.fetch === 'remember') {
          const snapshot = await transferClient.request('getRemotes', { repoPath: activeRepo });
          if (cancelled) return;
          source = getBackgroundFetchRemote(snapshot, preferences) ?? null;
        }
        const [byVersion, referenceStatus] = await withReadPriority(
          () =>
            Promise.all([
              gitClient.runGitCommandForRepo(activeRepo, 'tag', '-l', '--sort=-v:refname'),
              source
                ? gitClient.runGitCommandForRepo(activeRepo, 'forEachRef', TAG_REFERENCE_STATUS_FORMAT, 'refs/tags', remoteTagTrackingRefPrefix(source))
                : Promise.resolve(null),
            ]),
          'repository',
        );
        if (cancelled) return;
        setTagRemoteName(source);
        setTags(byVersion.success ? parseTags(byVersion.data) : []);
        setTagConflicts(referenceStatus?.success ? parseConflictingTagNames(referenceStatus.data, source) : []);
      } catch {
        if (cancelled) return;
        setTags([]);
        setTagConflicts([]);
      }
    };

    fetchTags();
    return () => {
      cancelled = true;
    };
  }, [activeRepo, refreshTrigger, trackedRemoteName]);

  const handleCreateTag = async () => {
    const repoAtDialogOpen = activeRepo;
    if (!repoAtDialogOpen) return;
    setInputDialog(
      buildCreateTagDialog({
        currentBranch,
        t,
        tr,
        onCreate: async (name, message) => {
          if (message) {
            await runGitCommand(
              gitClient.buildCreateTagArgs(name, { message }),
              formatTranslated(tr, 'Tag "{0}" erstellt.', 'Created tag "{0}".', name),
              undefined,
              {
                expectedRepoPath: repoAtDialogOpen,
              },
            );
          } else {
            await runGitCommand(gitClient.buildCreateTagArgs(name), formatTranslated(tr, 'Tag "{0}" erstellt.', 'Created tag "{0}".', name), undefined, {
              expectedRepoPath: repoAtDialogOpen,
            });
          }
        },
      }),
    );
  };

  const handleDeleteTag = async (tagName: string) => {
    const repoAtDialogOpen = activeRepo;
    if (!repoAtDialogOpen) return;
    const adoptsTrackedRemoteTag = Boolean(tagRemoteName && tagConflicts.includes(tagName));
    setConfirmDialog(
      buildDeleteTagDialog({
        tagName,
        t,
        tr,
        onDelete: async () => {
          const deleted = await runGitCommand(
            gitClient.buildDeleteTagArgs(tagName),
            formatTranslated(tr, 'Tag "{0}" gelöscht.', 'Deleted tag "{0}".', tagName),
            undefined,
            {
              expectedRepoPath: repoAtDialogOpen,
            },
          );
          if (!deleted || !adoptsTrackedRemoteTag || !tagRemoteName) return;

          // The user explicitly chose to remove the conflicting local tag.
          // Adopt the inspected tracking ref locally, retaining annotated-tag
          // metadata without an unscoped network fetch.
          await runGitCommand(
            gitWorkflowCommands.adoptTrackedRemoteTag(tagRemoteName, tagName),
            formatTranslated(tr, 'Remote-Tag "{0}" lokal übernommen.', 'Remote tag "{0}" adopted locally.', tagName),
            undefined,
            { expectedRepoPath: repoAtDialogOpen },
          );
        },
      }),
    );
  };

  const handleSelectTag = useCallback(
    async (tagName: string) => {
      if (!activeRepo || !gitClient.isAvailable()) return;

      try {
        const repoAtStart = activeRepo;
        const tagRef = `refs/tags/${tagName}^{commit}`;
        const result = await gitClient.runGitCommandForRepo(repoAtStart, 'show', '--quiet', '--format=%H', tagRef);
        if (repoAtStart !== activeRepoRef.current) return;
        const hash =
          String(result.data || '')
            .trim()
            .split(/\s+/)[0] || '';

        if (!result.success || !isFullGitObjectId(hash)) {
          setGitActionToast({
            msg:
              result.error || formatTranslated(tr, 'Commit fuer Tag "{0}" konnte nicht gefunden werden.', 'Could not find the commit for tag "{0}".', tagName),
            isError: true,
          });
          return;
        }

        onNavigateToCommit(hash);
      } catch (error: any) {
        setGitActionToast({
          msg: error?.message || formatTranslated(tr, 'Tag "{0}" konnte nicht geoeffnet werden.', 'Could not open tag "{0}".', tagName),
          isError: true,
        });
      }
    },
    [activeRepo, onNavigateToCommit, setGitActionToast, tr],
  );

  const handlePushTags = async () => {
    if (!activeRepo) return;
    requestRemoteTransfer({ repoPath: activeRepo, mode: 'push', tagNames: tags, selectTags: true });
  };

  return {
    tags,
    tagConflicts,
    handleCreateTag,
    handleDeleteTag,
    handleSelectTag,
    handlePushTags,
  };
};
