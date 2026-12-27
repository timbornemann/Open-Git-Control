import { useI18n } from '@/i18n';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DiffRequest } from '@/types/diff';
import type { EditorPosition } from '@/types/editor';
import { extractGitObjectId } from '@/utils/gitObjectId';
import { fileViewerIdentity, fileViewerRequestFromDiff, fileViewerRequestFromWorkingFile } from '@/components/file-viewer/fileViewerRequest';
import {
  requestWorkingDirectoryNavigation,
  setActiveWorkingDirectoryNavigationGuard,
  type WorkingDirectoryNavigationTarget,
} from '@/components/working-directory/workingDirectoryNavigationGuard';
import type { RepositoryContextValue } from '@/contexts/app-state/types';

type WorkingTreeSelection = {
  path: string;
  source: 'staged' | 'unstaged';
};

export type CommitHistoryEntry = { hash: string | null; diffRequest: DiffRequest | null };

export type WorkingDirectoryFileSelection = {
  path: string;
  repoPath: string;
  position?: EditorPosition;
};

export type { WorkingDirectoryNavigationGuard } from '@/components/working-directory/workingDirectoryNavigationGuard';

type Params = {
  autoOpenConflictResolverPath?: string | null;
  onAutoOpenConflictResolverConsumed?: () => void;
  setSelectedCommit: (hash: string | null) => void;
  activeRepo: string | null;
  onOpenRepoWorkspace: RepositoryContextValue['onOpenRepoWorkspace'];
  commitNavigationRequest?: { hash: string; requestId: number } | null;
  onNavigateToCommit?: (hash: string) => void;
};

const normalizeCommitHash = (value: string | null | undefined): string | null => {
  return extractGitObjectId(value);
};

export const getActiveWorkingDirectoryFilePath = (selection: WorkingDirectoryFileSelection | null, activeRepo: string | null): string | null => {
  return selection?.repoPath === activeRepo ? selection.path : null;
};

export const useMainViewInspector = ({
  autoOpenConflictResolverPath,
  onAutoOpenConflictResolverConsumed,
  setSelectedCommit,
  activeRepo,
  onOpenRepoWorkspace,
  commitNavigationRequest,
  onNavigateToCommit,
}: Params) => {
  const { t } = useI18n();
  const [diffSelection, setDiffSelection] = useState<{ request: DiffRequest; repoPath: string } | null>(null);
  const activeDiffRequest = diffSelection?.repoPath === activeRepo ? diffSelection.request : null;
  const setActiveDiffRequest = useCallback(
    (value: DiffRequest | null) => setDiffSelection(value && activeRepo ? { request: value, repoPath: activeRepo } : null),
    [activeRepo],
  );
  const [activeConflictPath, setActiveConflictPath] = useState<string | null>(null);
  const [showRecoveryCenter, setShowRecoveryCenter] = useState(false);
  const [commitHistoryStack, setCommitHistoryStack] = useState<CommitHistoryEntry[]>([]);
  const activeRepoRef = useRef(activeRepo);
  activeRepoRef.current = activeRepo;
  const [workingTreeSelection, setWorkingTreeSelection] = useState<WorkingTreeSelection | null>(null);
  const [workingDirectoryFile, setWorkingDirectoryFile] = useState<WorkingDirectoryFileSelection | null>(null);
  const [isCommitInspectorOpen, setIsCommitInspectorOpen] = useState(false);
  const handledNavigationRequestIdRef = useRef<number | null>(null);
  const preserveNextNavigationHistoryRef = useRef(false);
  const pendingWorkingTreeCommitRef = useRef<{ repoPath: string; hash: string; path: string } | null>(null);
  // Commit and conflict requests are published only after the workspace navigation was accepted.
  useEffect(() => {
    if (!autoOpenConflictResolverPath) return;
    setActiveConflictPath(autoOpenConflictResolverPath);
    setActiveDiffRequest(null);
    setShowRecoveryCenter(false);
    setWorkingTreeSelection(null);
    setWorkingDirectoryFile(null);
    setIsCommitInspectorOpen(false);
    setCommitHistoryStack([]);
    setSelectedCommit(null);
    onAutoOpenConflictResolverConsumed?.();
  }, [autoOpenConflictResolverPath, onAutoOpenConflictResolverConsumed, setSelectedCommit, setActiveDiffRequest]);

  useLayoutEffect(() => {
    pendingWorkingTreeCommitRef.current = null;
    setActiveDiffRequest(null);
    setActiveConflictPath(null);
    setCommitHistoryStack([]);
    setWorkingTreeSelection(null);
    setWorkingDirectoryFile(null);
    setIsCommitInspectorOpen(false);
    setShowRecoveryCenter(false);
  }, [activeRepo, setActiveDiffRequest]);

  // A file path is only meaningful in the repository from which it was
  // selected. Deriving the exposed value keeps a stale selection from ever
  // mounting a viewer against a newly active repository, even before the
  // repository-switch cleanup above has run.
  const workingDirectoryFilePath = getActiveWorkingDirectoryFilePath(workingDirectoryFile, activeRepo);
  const workingDirectoryFilePosition = workingDirectoryFile?.repoPath === activeRepo ? workingDirectoryFile?.position : undefined;

  useLayoutEffect(() => {
    const request = commitNavigationRequest;
    if (!request) return;
    if (handledNavigationRequestIdRef.current === request.requestId) return;
    handledNavigationRequestIdRef.current = request.requestId;

    const pendingFile = pendingWorkingTreeCommitRef.current;
    pendingWorkingTreeCommitRef.current = null;
    setActiveDiffRequest(
      pendingFile?.repoPath === activeRepo && pendingFile.hash === request.hash ? { source: 'commit', path: pendingFile.path, commitHash: request.hash } : null,
    );
    setActiveConflictPath(null);
    setShowRecoveryCenter(false);
    setWorkingTreeSelection(null);
    setWorkingDirectoryFile(null);
    setIsCommitInspectorOpen(true);
    if (preserveNextNavigationHistoryRef.current) {
      preserveNextNavigationHistoryRef.current = false;
    } else {
      setCommitHistoryStack([]);
    }
    setSelectedCommit(request.hash);
  }, [activeRepo, commitNavigationRequest, setSelectedCommit, setActiveDiffRequest]);

  const openWorkspaceTarget = useCallback(
    (target: WorkingDirectoryNavigationTarget, select: () => void) => {
      onOpenRepoWorkspace(() => {
        if (activeRepoRef.current === activeRepo) select();
      }, target);
    },
    [activeRepo, onOpenRepoWorkspace],
  );

  const handleToggleRecoveryCenter = useCallback(() => {
    openWorkspaceTarget({ kind: 'view', label: t('ui.useMainViewInspector.recoveryCenter') }, () => {
      setActiveDiffRequest(null);
      setActiveConflictPath(null);
      setWorkingDirectoryFile(null);
      setShowRecoveryCenter((prev) => !prev);
    });
  }, [openWorkspaceTarget, setActiveDiffRequest, t]);

  const handleOpenDiff = useCallback(
    (diffRequest: DiffRequest) => {
      if (!activeRepo) return;
      openWorkspaceTarget(
        { kind: 'file', path: diffRequest.path, identity: fileViewerIdentity(fileViewerRequestFromDiff(activeRepo, diffRequest)), view: 'diff' },
        () => {
          setShowRecoveryCenter(false);
          setActiveConflictPath(null);
          setWorkingDirectoryFile(null);
          setWorkingTreeSelection(diffRequest.source === 'commit' ? null : { path: diffRequest.path, source: diffRequest.source });
          setActiveDiffRequest(diffRequest);
        },
      );
    },
    [activeRepo, openWorkspaceTarget, setActiveDiffRequest],
  );

  const handleOpenConflictResolver = useCallback(
    (filePath: string) => {
      openWorkspaceTarget({ kind: 'view', label: t('ui.useMainViewInspector.conflictResolverForFilePath', { filePath }) }, () => {
        setActiveDiffRequest(null);
        setShowRecoveryCenter(false);
        setActiveConflictPath(filePath);
        setWorkingTreeSelection(null);
        setWorkingDirectoryFile(null);
        setCommitHistoryStack([]);
        setSelectedCommit(null);
      });
    },
    [openWorkspaceTarget, t, setActiveDiffRequest, setSelectedCommit],
  );

  const handleSelectCommitDirect = useCallback(
    (hash: string | null) => {
      const normalized = normalizeCommitHash(hash);
      setWorkingTreeSelection(null);
      setActiveConflictPath(null);
      setCommitHistoryStack([]);
      setIsCommitInspectorOpen(Boolean(normalized));
      setSelectedCommit(normalized);
    },
    [setSelectedCommit],
  );

  const handleSelectCommitFromHistory = useCallback(
    (hash: string, selectedCommit: string | null) => {
      const normalized = normalizeCommitHash(hash);
      if (!normalized || selectedCommit === normalized) return;

      requestWorkingDirectoryNavigation({ kind: 'view', label: t('ui.useMainViewInspector.commitHistory') }, () => {
        if (selectedCommit) {
          const previousDiff =
            activeDiffRequest?.source === 'commit' && normalizeCommitHash(activeDiffRequest.commitHash) === normalizeCommitHash(selectedCommit)
              ? activeDiffRequest
              : null;
          setCommitHistoryStack((prev) => [...prev, { hash: selectedCommit, diffRequest: previousDiff }]);
          preserveNextNavigationHistoryRef.current = Boolean(onNavigateToCommit);
        }
        setIsCommitInspectorOpen(true);
        if (onNavigateToCommit) onNavigateToCommit(normalized);
        else setSelectedCommit(normalized);
      });
    },
    [activeDiffRequest, onNavigateToCommit, setSelectedCommit, t],
  );

  const handleSelectWorkingTreeFile = useCallback(
    (path: string, source: 'staged' | 'unstaged') => {
      if (!activeRepo) return;
      openWorkspaceTarget({ kind: 'file', path, identity: fileViewerIdentity(fileViewerRequestFromDiff(activeRepo, { path, source })), view: 'diff' }, () => {
        setCommitHistoryStack([]);
        setActiveConflictPath(null);
        setIsCommitInspectorOpen(false);
        setSelectedCommit(null);
        setWorkingTreeSelection({ path, source });
        setWorkingDirectoryFile(null);
        setShowRecoveryCenter(false);
        setActiveDiffRequest({ path, source });
      });
    },
    [activeRepo, openWorkspaceTarget, setSelectedCommit, setActiveDiffRequest],
  );

  const handleOpenWorkingDirectoryFile = useCallback(
    (path: string, position?: EditorPosition) => {
      if (!activeRepo) return;
      openWorkspaceTarget({ kind: 'file', path, identity: fileViewerIdentity(fileViewerRequestFromWorkingFile(activeRepo, path)), view: 'text' }, () => {
        setActiveDiffRequest(null);
        setActiveConflictPath(null);
        setShowRecoveryCenter(false);
        setWorkingTreeSelection(null);
        setIsCommitInspectorOpen(false);
        setSelectedCommit(null);
        setWorkingDirectoryFile({ path, repoPath: activeRepo, position });
      });
    },
    [activeRepo, openWorkspaceTarget, setSelectedCommit, setActiveDiffRequest],
  );

  const handleWorkingDirectoryEntryInvalidated = useCallback(
    (entryPath: string) => {
      if (!workingDirectoryFile || (workingDirectoryFile.path !== entryPath && !workingDirectoryFile.path.startsWith(`${entryPath}/`))) return;
      setWorkingDirectoryFile((current) => (current === workingDirectoryFile ? null : current));
    },
    [workingDirectoryFile],
  );

  useEffect(
    () => () => {
      setActiveWorkingDirectoryNavigationGuard(null);
    },
    [],
  );

  const handleSelectCommitFromWorkingTree = useCallback(
    (hash: string, path = workingTreeSelection?.path) => {
      const normalized = normalizeCommitHash(hash);
      if (!normalized || !path || !activeRepo) return;
      const targetDiff: DiffRequest = { source: 'commit', path, commitHash: normalized };
      requestWorkingDirectoryNavigation(
        { kind: 'file', path, identity: fileViewerIdentity(fileViewerRequestFromDiff(activeRepo, targetDiff)), view: 'diff' },
        () => {
          if (activeRepoRef.current !== activeRepo) return;
          const previousDiff = workingTreeSelection ? { ...workingTreeSelection } : null;
          setCommitHistoryStack([{ hash: null, diffRequest: previousDiff }]);
          setWorkingTreeSelection(null);
          setWorkingDirectoryFile(null);
          setActiveConflictPath(null);
          setIsCommitInspectorOpen(true);
          if (onNavigateToCommit) {
            pendingWorkingTreeCommitRef.current = { repoPath: activeRepo, hash: normalized, path };
            preserveNextNavigationHistoryRef.current = true;
            onNavigateToCommit(normalized);
          } else {
            setActiveDiffRequest(targetDiff);
            setSelectedCommit(normalized);
          }
        },
      );
    },
    [activeRepo, onNavigateToCommit, setActiveDiffRequest, setSelectedCommit, workingTreeSelection],
  );

  const handleCommitBack = useCallback(() => {
    const previous = commitHistoryStack.at(-1);
    if (!previous) return;
    const target =
      previous.diffRequest && activeRepo
        ? {
            kind: 'file' as const,
            path: previous.diffRequest.path,
            identity: fileViewerIdentity(fileViewerRequestFromDiff(activeRepo, previous.diffRequest)),
            view: 'diff' as const,
          }
        : { kind: 'view' as const, label: t('ui.useMainViewInspector.commitHistory') };
    openWorkspaceTarget(target, () => {
      setCommitHistoryStack((stack) => stack.slice(0, -1));
      setActiveConflictPath(null);
      setWorkingDirectoryFile(null);
      setWorkingTreeSelection(
        previous.diffRequest && previous.diffRequest.source !== 'commit' ? { path: previous.diffRequest.path, source: previous.diffRequest.source } : null,
      );
      setShowRecoveryCenter(false);
      setIsCommitInspectorOpen(Boolean(previous.hash));
      setSelectedCommit(normalizeCommitHash(previous.hash));
      setActiveDiffRequest(previous.diffRequest);
    });
  }, [activeRepo, commitHistoryStack, openWorkspaceTarget, setActiveDiffRequest, setSelectedCommit, t]);

  const closeWorkingTreeFileDetails = useCallback(() => setWorkingTreeSelection(null), []);

  const closeConflictResolver = useCallback(() => {
    requestWorkingDirectoryNavigation({ kind: 'view', label: t('ui.useMainViewInspector.graph') }, () => setActiveConflictPath(null));
  }, [t]);

  const closeRecoveryCenter = useCallback(() => {
    requestWorkingDirectoryNavigation({ kind: 'view', label: t('ui.useMainViewInspector.graph') }, () => setShowRecoveryCenter(false));
  }, [t]);

  const returnToGraph = (from: 'file' | 'inspector') => {
    requestWorkingDirectoryNavigation({ kind: 'view', label: t('ui.useMainViewInspector.graph') }, () => {
      if (activeRepoRef.current !== activeRepo) return;
      setActiveDiffRequest(null);
      // The commit owns the file list and its Back history independently of the open diff.
      if (from === 'file' && activeDiffRequest?.source === 'commit') return;
      setWorkingDirectoryFile(null);
      handleSelectCommitDirect(null);
    });
  };

  const handleStageCommitOpen = useCallback(
    (onOpened?: () => void) => {
      onOpenRepoWorkspace(() => {
        setActiveDiffRequest(null);
        setActiveConflictPath(null);
        setShowRecoveryCenter(false);
        setWorkingDirectoryFile(null);
        handleSelectCommitDirect(null);
        onOpened?.();
      });
    },
    [handleSelectCommitDirect, onOpenRepoWorkspace, setActiveDiffRequest],
  );

  return {
    activeDiffRequest,
    activeConflictPath,
    closeConflictResolver,
    showRecoveryCenter,
    closeRecoveryCenter,
    commitHistoryStack,
    workingTreeSelection,
    workingDirectoryFilePath,
    workingDirectoryFilePosition,
    isCommitInspectorOpen,
    handleToggleRecoveryCenter,
    handleOpenDiff,
    handleOpenConflictResolver,
    handleSelectCommitDirect,
    handleSelectCommitFromHistory,
    handleSelectWorkingTreeFile,
    handleOpenWorkingDirectoryFile,
    handleWorkingDirectoryEntryInvalidated,
    setWorkingDirectoryNavigationGuard: setActiveWorkingDirectoryNavigationGuard,
    handleSelectCommitFromWorkingTree,
    handleCommitBack,
    closeFileViewer: () => returnToGraph('file'),
    closeInspector: () => returnToGraph('inspector'),
    closeWorkingTreeFileDetails,
    handleStageCommitOpen,
  };
};
