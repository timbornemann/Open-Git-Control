import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ToastMessage } from '@/types/git';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { gitErrorToast } from '@/utils/gitErrorToast';
import { GitIpcError } from '@/services/gitIpcError';
import {
  basename,
  buildConflictResolution,
  convertLineEndings,
  countConflictMarkerLines,
  detectLineEnding,
  hasConflictMarkerLines,
  parseConflictBlocks,
  replaceConflictBlock,
} from './utils';
import type { ConfirmDialogState, ConflictEditorState, ConflictResolutionChoice, GitStatusWithConflicts } from './types';
import { useConflictAutoOpen } from './useConflictAutoOpen';
import { useConflictBlockCounts } from './useConflictBlockCounts';
import { useConflictNavigation } from './useConflictNavigation';
import { useConflictDraftNavigation } from './useConflictDraftNavigation';
import { requestWorkingDirectoryNavigation } from '@/components/working-directory/workingDirectoryNavigationGuard';
import { useSequencerOperation } from './useSequencerOperation';
import { buildCherryPickAbortDialog, buildMergeAbortDialog, buildRebaseAbortDialog } from './conflictAbortDialogs';

type Params = {
  repoPath: string | null;
  status: GitStatusWithConflicts | null;
  setToast: (msg: ToastMessage | null) => void;
  setConfirmDialog: (d: ConfirmDialogState | null) => void;
  git: (args: string[], msg: string, notify?: boolean) => Promise<boolean>;
  refresh: () => Promise<void>;
  onRepoChanged?: () => void;
  initialConflictPath?: string | null;
  isConflictOnly: boolean;
  onOpenConflictResolver?: (filePath: string) => void;
  onCloseConflictResolver?: () => void;
};

export const useConflictResolver = ({
  repoPath,
  status,
  setToast,
  setConfirmDialog,
  git,
  refresh,
  onRepoChanged,
  initialConflictPath,
  isConflictOnly,
  onOpenConflictResolver,
  onCloseConflictResolver,
}: Params) => {
  const { t } = useI18n();
  const [conflictEditor, setConflictEditor] = useState<ConflictEditorState | null>(null);
  const [isConflictEditorLoading, setIsConflictEditorLoading] = useState(false);
  const [selectedConflictBlockIndex, setSelectedConflictBlockIndex] = useState(0);
  const sequencerOperation = useSequencerOperation(repoPath);

  const conflictManualScrollRef = useRef<HTMLDivElement>(null);
  const conflictEditorRef = useRef<ConflictEditorState | null>(null);
  conflictEditorRef.current = conflictEditor;
  const repoGenerationRef = useRef(0);
  const editorRequestRef = useRef(0);
  const editorSessionRef = useRef(0);
  const activeConflictActionRef = useRef<number | null>(null);
  const nextConflictActionIdRef = useRef(0);
  const { conflictBlockCountsByPath, isConflictBlockCountPending } = useConflictBlockCounts({ repoPath, status });

  useLayoutEffect(() => {
    repoGenerationRef.current += 1;
    editorRequestRef.current += 1;
    editorSessionRef.current += 1;
    activeConflictActionRef.current = null;
    setConflictEditor(null);
    setIsConflictEditorLoading(false);
    setSelectedConflictBlockIndex(0);
  }, [repoPath]);

  useEffect(() => {
    if (!conflictEditorRef.current && (status?.conflicts || []).length === 0) {
      editorRequestRef.current += 1;
      editorSessionRef.current += 1;
    }
  }, [status?.conflicts]);

  const loadConflictEditor = useCallback(
    async (filePath: string, initialBlockIndex = 0) => {
      if (!repoPath || !gitClient.isAvailable()) return;
      const repoGeneration = repoGenerationRef.current;
      const requestId = ++editorRequestRef.current;
      const editorSession = ++editorSessionRef.current;
      const isCurrentRequest = () =>
        repoGeneration === repoGenerationRef.current && requestId === editorRequestRef.current && editorSession === editorSessionRef.current;
      setIsConflictEditorLoading(true);
      try {
        const result = await gitClient.readRepoFile(filePath, repoPath);
        if (!isCurrentRequest()) return;
        if (!result.success || typeof result.data !== 'string') {
          setToast(gitErrorToast(result, t('ui.useConflictResolver.couldNotLoadFileFilePath', { filePath })));
          return;
        }
        const content = result.data;
        const parsedBlocks = parseConflictBlocks(content);
        const requestedIndex = Number.isFinite(initialBlockIndex) ? Math.max(0, Math.floor(initialBlockIndex)) : 0;
        const boundedIndex = parsedBlocks.length > 0 ? Math.min(requestedIndex, parsedBlocks.length - 1) : 0;
        setConflictEditor({ filePath, originalContent: content, content, lineEnding: detectLineEnding(content), isSaving: false });
        setSelectedConflictBlockIndex(boundedIndex);
      } catch (error: any) {
        if (!isCurrentRequest()) return;
        setToast({ msg: error?.message || t('ui.useConflictResolver.couldNotLoadFileFilePath', { filePath }), isError: true });
      } finally {
        if (isCurrentRequest()) setIsConflictEditorLoading(false);
      }
    },
    [repoPath, setToast, t],
  );

  const openConflictEditor = useCallback(
    async (filePath: string, initialBlockIndex = 0, reload = false) => {
      if (conflictEditor?.filePath === filePath && !reload) return;
      if (conflictEditor && (conflictEditor.isSaving || conflictEditor.content !== conflictEditor.originalContent)) {
        requestWorkingDirectoryNavigation({ kind: 'file', path: filePath }, () => void loadConflictEditor(filePath, initialBlockIndex));
        return;
      }
      await loadConflictEditor(filePath, initialBlockIndex);
    },
    [conflictEditor, loadConflictEditor],
  );

  const reloadActiveConflictEditor = useCallback(async () => {
    if (!conflictEditor) return;
    await openConflictEditor(conflictEditor.filePath, 0, true);
  }, [conflictEditor, openConflictEditor]);

  const conflictBlocks = useMemo(() => {
    if (!conflictEditor) return [];
    return parseConflictBlocks(conflictEditor.content);
  }, [conflictEditor]);

  const selectedConflictBlock = useMemo(() => {
    if (conflictBlocks.length === 0) return null;
    const safeIndex = Math.min(selectedConflictBlockIndex, conflictBlocks.length - 1);
    return conflictBlocks[safeIndex] || null;
  }, [conflictBlocks, selectedConflictBlockIndex]);

  const conflictMarkerStats = useMemo(() => {
    if (!conflictEditor) return { starts: 0, bases: 0, separators: 0, ends: 0 };
    return countConflictMarkerLines(conflictEditor.content);
  }, [conflictEditor]);

  const hasRawConflictMarkers = conflictMarkerStats.starts + conflictMarkerStats.bases + conflictMarkerStats.separators + conflictMarkerStats.ends > 0;
  const hasBalancedConflictMarkers =
    conflictMarkerStats.starts === conflictMarkerStats.separators &&
    conflictMarkerStats.starts === conflictMarkerStats.ends &&
    conflictMarkerStats.bases <= conflictMarkerStats.starts;
  const isStructuredConflictViewLocked = hasRawConflictMarkers && (!hasBalancedConflictMarkers || conflictBlocks.length !== conflictMarkerStats.starts);
  const isConflictEditorDirty = Boolean(conflictEditor && conflictEditor.content !== conflictEditor.originalContent);

  useConflictAutoOpen({
    status,
    conflictEditor,
    setConflictEditor,
    setSelectedConflictBlockIndex,
    openConflictEditor,
    initialConflictPath,
    isConflictOnly,
    onOpenConflictResolver,
    onCloseConflictResolver,
  });

  const applyConflictChoiceToSelected = useCallback(
    (choice: ConflictResolutionChoice) => {
      if (!conflictEditor) return;
      const blocks = parseConflictBlocks(conflictEditor.content);
      if (blocks.length === 0) return;
      const blockIndex = Math.min(selectedConflictBlockIndex, blocks.length - 1);
      const block = blocks[blockIndex];
      if (!block) return;
      const nextContent = replaceConflictBlock(conflictEditor.content, block, buildConflictResolution(block, choice, detectLineEnding(conflictEditor.content)));
      setConflictEditor((prev) => {
        if (!prev || prev.filePath !== conflictEditor.filePath) return prev;
        return { ...prev, content: nextContent };
      });
      const selectedLabel =
        choice === 'ours'
          ? t('generated.components.staging_area.conflictresolverpanel.current_version_5aeac7d3')
          : choice === 'theirs'
            ? t('generated.components.staging_area.conflictresolverpanel.incoming_version_321cfa46')
            : t('generated.components.staging_area.useconflictresolver.both_sides_a40e890e');
      setToast({
        msg: t('ui.useConflictResolver.appliedSelectedLabelForBlockValue', { selectedLabel, value: blockIndex + 1 }),
        isError: false,
      });
    },
    [conflictEditor, selectedConflictBlockIndex, setToast, t],
  );

  const applyConflictChoiceToAll = useCallback(
    (choice: ConflictResolutionChoice) => {
      if (!conflictEditor) return;
      const blocks = parseConflictBlocks(conflictEditor.content);
      if (blocks.length === 0) return;
      let nextContent = conflictEditor.content;
      const lineEnding = detectLineEnding(conflictEditor.content);
      for (let i = blocks.length - 1; i >= 0; i -= 1) {
        nextContent = replaceConflictBlock(nextContent, blocks[i], buildConflictResolution(blocks[i], choice, lineEnding));
      }
      setConflictEditor((prev) => {
        if (!prev || prev.filePath !== conflictEditor.filePath) return prev;
        return { ...prev, content: nextContent };
      });
      setSelectedConflictBlockIndex(0);
      const selectedLabel =
        choice === 'ours'
          ? t('generated.components.staging_area.conflictresolverpanel.current_version_5aeac7d3')
          : choice === 'theirs'
            ? t('generated.components.staging_area.conflictresolverpanel.incoming_version_321cfa46')
            : t('generated.components.staging_area.useconflictresolver.both_sides_a40e890e');
      setToast({ msg: t('ui.useConflictResolver.appliedSelectedLabelForAllConflictBlocks', { selectedLabel }), isError: false });
    },
    [conflictEditor, setToast, t],
  );

  const resolveConflictByDeletion = useCallback(
    async (filePath: string) => {
      if (activeConflictActionRef.current !== null) return;
      const actionId = ++nextConflictActionIdRef.current;
      const repoGeneration = repoGenerationRef.current;
      const editorSession = editorSessionRef.current;
      activeConflictActionRef.current = actionId;
      try {
        // Accept the deletion side of a modify/delete conflict (`git rm`).
        const didResolve = await git(
          ['conflictTakeDeleted', filePath],
          t('ui.useConflictResolver.tookDeletedSideForBasename', { basename: basename(filePath) }),
        );
        if (
          !didResolve ||
          repoGeneration !== repoGenerationRef.current ||
          editorSession !== editorSessionRef.current ||
          activeConflictActionRef.current !== actionId
        ) {
          return;
        }
        if (conflictEditor?.filePath === filePath) {
          setConflictEditor(null);
          setSelectedConflictBlockIndex(0);
        }
      } finally {
        if (activeConflictActionRef.current === actionId) activeConflictActionRef.current = null;
      }
    },
    [conflictEditor, git, t],
  );

  const resetConflictEditorDraft = useCallback(() => {
    if (!conflictEditor) return;
    setConflictEditor((prev) => {
      if (!prev || prev.filePath !== conflictEditor.filePath) return prev;
      return { ...prev, content: prev.originalContent };
    });
    setToast({ msg: t('generated.components.staging_area.useconflictresolver.discarded_local_editor_changes_297514e3'), isError: false });
  }, [conflictEditor, setToast, t]);

  const saveConflictEditor = useCallback(
    async (markResolvedAfterSave: boolean): Promise<boolean> => {
      if (!repoPath || !gitClient.isAvailable() || !conflictEditor || activeConflictActionRef.current !== null) return false;
      if (markResolvedAfterSave && hasConflictMarkerLines(conflictEditor.content)) {
        setToast({
          msg: t('generated.components.staging_area.useconflictresolver.before_save_mark_as_resolved_all_conflict_markers_must_b_f4e68eaf'),
          isError: true,
        });
        return false;
      }
      const targetPath = conflictEditor.filePath;
      const targetContent = convertLineEndings(conflictEditor.content, conflictEditor.lineEnding);
      const repoGeneration = repoGenerationRef.current;
      const editorSession = editorSessionRef.current;
      const actionId = ++nextConflictActionIdRef.current;
      activeConflictActionRef.current = actionId;
      const isCurrentAction = () =>
        repoGeneration === repoGenerationRef.current && editorSession === editorSessionRef.current && activeConflictActionRef.current === actionId;
      setConflictEditor((prev) => {
        if (!prev || prev.filePath !== targetPath) return prev;
        return { ...prev, isSaving: true };
      });
      try {
        const writeResult = await gitClient.writeRepoFile(targetPath, targetContent, repoPath);
        if (!isCurrentAction()) return false;
        if (!writeResult.success) throw new Error(writeResult.error || t('generated.components.staging_area.useconflictresolver.could_not_save_file_6d41241a'));
        setConflictEditor((prev) => {
          if (!prev || prev.filePath !== targetPath) return prev;
          return { ...prev, content: prev.content === conflictEditor.content ? targetContent : prev.content, originalContent: targetContent };
        });
        if (markResolvedAfterSave) {
          const stageResult = await gitClient.runGitCommandForRepo(repoPath, 'conflictMarkResolved', targetPath);
          if (!isCurrentAction()) return false;
          if (!stageResult.success)
            throw new GitIpcError(stageResult, t('generated.components.staging_area.useconflictresolver.could_not_mark_file_as_resolved_f7ee9c12'));
        }
        setToast({
          msg: markResolvedAfterSave
            ? t('ui.useConflictResolver.savedBasenameResolved', { basename: basename(targetPath) })
            : t('ui.useConflictResolver.savedBasename', { basename: basename(targetPath) }),
          isError: false,
        });
        if (onRepoChanged) onRepoChanged();
        await refresh();
        if (markResolvedAfterSave && isCurrentAction()) {
          setConflictEditor(null);
          setSelectedConflictBlockIndex(0);
        } else if (isCurrentAction()) {
          setConflictEditor((prev) => (prev?.filePath === targetPath ? { ...prev, isSaving: false } : prev));
        }
        const latest = conflictEditorRef.current;
        return isCurrentAction() && latest?.filePath === targetPath && convertLineEndings(latest.content, conflictEditor.lineEnding) === targetContent;
      } catch (error: any) {
        if (!isCurrentAction()) return false;
        setConflictEditor((prev) => {
          if (!prev || prev.filePath !== targetPath) return prev;
          return { ...prev, isSaving: false };
        });
        setToast({
          msg: error?.message || t('generated.components.staging_area.useconflictresolver.could_not_save_conflict_file_e9930739'),
          isError: true,
          gitError: error instanceof GitIpcError ? error.gitError : undefined,
        });
        return false;
      } finally {
        if (activeConflictActionRef.current === actionId) activeConflictActionRef.current = null;
      }
    },
    [conflictEditor, onRepoChanged, refresh, repoPath, setToast, t],
  );

  useConflictDraftNavigation(repoPath, conflictEditor, setConfirmDialog, () => saveConflictEditor(false), resetConflictEditorDraft);

  const markConflictResolvedAndSync = useCallback(
    async (filePath: string) => {
      if (!conflictEditor || conflictEditor.filePath !== filePath) return;
      // The stage step must always follow persistence of the exact draft shown
      // in the editor. Staging the existing working-tree file directly can
      // otherwise commit conflict markers that the user already resolved here.
      await saveConflictEditor(true);
    },
    [conflictEditor, saveConflictEditor],
  );

  const mergeContinue = useCallback(
    () => git(['mergeContinue'], t('generated.components.staging_area.useconflictresolver.merge_continued_fc503f43'), true),
    [git, t],
  );
  const mergeAbort = useCallback(() => {
    setConfirmDialog(
      buildMergeAbortDialog({
        t,
        onConfirm: async () => {
          await git(['mergeAbort'], t('generated.components.staging_area.useconflictresolver.merge_aborted_1750e90f'), true);
        },
      }),
    );
  }, [setConfirmDialog, t, git]);

  const rebaseContinue = useCallback(
    () => git(['rebaseContinue'], t('generated.components.staging_area.useconflictresolver.rebase_continued_d91def08'), true),
    [git, t],
  );
  const rebaseAbort = useCallback(() => {
    setConfirmDialog(
      buildRebaseAbortDialog({
        t,
        onConfirm: async () => {
          await git(['rebaseAbort'], t('generated.components.staging_area.useconflictresolver.rebase_aborted_339ee787'), true);
        },
      }),
    );
  }, [setConfirmDialog, t, git]);

  const cherryPickContinue = useCallback(
    () => git(['cherryPickContinue'], t('generated.components.staging_area.useconflictresolver.cherry_pick_continued_f1a2b3c4'), true),
    [git, t],
  );
  const cherryPickAbort = useCallback(() => {
    setConfirmDialog(
      buildCherryPickAbortDialog({
        t,
        onConfirm: async () => {
          await git(['cherryPickAbort'], t('generated.components.staging_area.useconflictresolver.cherry_pick_aborted_d5e6f7a8'), true);
        },
      }),
    );
  }, [setConfirmDialog, t, git]);

  const onConflictEditorContentChange = useCallback((filePath: string, nextContent: string) => {
    setConflictEditor((prev) => {
      if (!prev || prev.filePath !== filePath) return prev;
      return { ...prev, content: nextContent };
    });
  }, []);

  const navigation = useConflictNavigation({
    status,
    conflictEditor,
    conflictBlocks,
    selectedConflictBlock,
    selectedConflictBlockIndex,
    setSelectedConflictBlockIndex,
    isStructuredConflictViewLocked,
    conflictManualScrollRef,
    openConflictEditor,
  });

  const blockCountForPath = useCallback(
    (path: string) => {
      if (conflictEditor?.filePath === path) return conflictBlocks.length;
      return conflictBlockCountsByPath[path] ?? 0;
    },
    [conflictEditor, conflictBlocks.length, conflictBlockCountsByPath],
  );

  return {
    conflictEditor,
    setConflictEditor,
    isConflictEditorLoading,
    selectedConflictBlockIndex,
    setSelectedConflictBlockIndex,
    conflictBlockCountsByPath,
    isConflictBlockCountPending,
    conflictManualScrollRef,
    conflictBlocks,
    selectedConflictBlock,
    conflictMarkerStats,
    isStructuredConflictViewLocked,
    isConflictEditorDirty,
    sequencerOperation,
    openConflictEditor,
    reloadActiveConflictEditor,
    applyConflictChoiceToSelected,
    applyConflictChoiceToAll,
    markConflictResolvedAndSync,
    resolveConflictByDeletion,
    resetConflictEditorDraft,
    saveConflictEditor,
    mergeContinue,
    mergeAbort,
    rebaseContinue,
    rebaseAbort,
    cherryPickContinue,
    cherryPickAbort,
    onConflictEditorContentChange,
    // Navigation
    conflictPaths: navigation.conflictPaths,
    safeSelectedConflictBlockIndex: navigation.safeSelectedConflictBlockIndex,
    activeConflictFileIndex: navigation.activeConflictFileIndex,
    canUseStructuredConflictNavigation: navigation.canUseStructuredConflictNavigation,
    hasPreviousConflictTarget: navigation.hasPreviousConflictTarget,
    hasNextConflictTarget: navigation.hasNextConflictTarget,
    navigateToPreviousConflict: navigation.navigateToPreviousConflict,
    navigateToNextConflict: navigation.navigateToNextConflict,
    blockCountForPath,
  };
};
