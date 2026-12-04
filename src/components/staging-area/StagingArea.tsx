import React, { useCallback, useMemo, useState } from 'react';
import { useAppToastSetter } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import { useSettingsContext, useUIContext } from '@/contexts/AppStateContext';
import { getCommitMessageStyleLabel } from '@/utils/commitMessagePreferences';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { ConflictResolverPanel } from './ConflictResolverPanel';
import { StagingCommitPanel } from './StagingCommitPanel';
import { StagingContextMenu } from './StagingContextMenu';
import { UntrackFilesDialog } from './UntrackFilesDialog';
import { useUntrackFiles } from './useUntrackFiles';
import { StagingFileSections } from './StagingFileSections';
import { StagingToolbar } from './StagingToolbar';
import { StashPanel } from './StashPanel';
import type { GitStatusWithConflicts, StagingAreaProps } from './types';
import { useAiCommit } from './useAiCommit';
import { useAiCommitMessageDialog } from './useAiCommitMessageDialog';
import { useCommitForm } from './useCommitForm';
import { useConflictResolver } from './useConflictResolver';
import { useFileOperations } from './useFileOperations';
import type { SequencerOperation } from './sequencerState';

type SequencerActionProps = {
  onMergeContinue?: () => void;
  onMergeAbort?: () => void;
  onRebaseContinue?: () => void;
  onRebaseAbort?: () => void;
  onCherryPickContinue?: () => void;
  onCherryPickAbort?: () => void;
};

const getSequencerActionProps = (operation: SequencerOperation | null, actions: Required<SequencerActionProps>): SequencerActionProps => {
  if (operation === 'merge') return { onMergeContinue: actions.onMergeContinue, onMergeAbort: actions.onMergeAbort };
  if (operation === 'rebase') return { onRebaseContinue: actions.onRebaseContinue, onRebaseAbort: actions.onRebaseAbort };
  if (operation === 'cherry-pick') return { onCherryPickContinue: actions.onCherryPickContinue, onCherryPickAbort: actions.onCherryPickAbort };
  return {};
};

const sharedWorkingTreeMatchesRepository = ({
  repoPath,
  workingTreeRepoPath,
  workingTreeSnapshot,
  workingTreeStatus,
}: Pick<StagingAreaProps, 'repoPath' | 'workingTreeRepoPath' | 'workingTreeSnapshot' | 'workingTreeStatus'>): boolean => {
  if (!repoPath) return false;
  if (workingTreeRepoPath !== undefined) {
    return Boolean(workingTreeRepoPath && normalizeRepoPathKey(workingTreeRepoPath) === normalizeRepoPathKey(repoPath));
  }
  return Boolean(
    workingTreeStatus !== undefined && (!workingTreeSnapshot || normalizeRepoPathKey(workingTreeSnapshot.repoPath) === normalizeRepoPathKey(repoPath)),
  );
};

const canStageAllChanges = (status: GitStatusWithConflicts, isBareRepository: boolean, isStagingDisabled: boolean): boolean =>
  !isBareRepository && !isStagingDisabled && status.unstaged.length + status.untracked.length > 0;

function sharedWorkingTreeInputs(props: StagingAreaProps) {
  const matches = sharedWorkingTreeMatchesRepository(props);
  const snapshot = matches ? props.workingTreeSnapshot : null;
  const isBareRepository = Boolean(snapshot?.isBare);
  if (!props.onRefreshWorkingTree) return { isBareRepository };
  return {
    isBareRepository,
    externalRepoPath: matches ? props.repoPath : null,
    externalStatus: matches ? (props.workingTreeStatus ?? null) : null,
    externalStats: matches ? (props.workingTreeStats ?? null) : null,
    externalStatusRaw: props.workingTreeStatusRaw ?? snapshot?.statusRaw,
    externalSnapshotId: snapshot?.snapshotId ?? null,
    externalRefresh: props.onRefreshWorkingTree,
  };
}

function StagingEmptyState({
  status,
  visibleFiles,
  isConflictOnly,
  isFiltering,
}: {
  status: GitStatusWithConflicts;
  visibleFiles: GitStatusWithConflicts;
  isConflictOnly: boolean;
  isFiltering: boolean;
}) {
  const { t } = useI18n();
  if (isFiltering && !isConflictOnly) {
    if (Object.values(visibleFiles).some((entries) => entries.length > 0)) return null;
    return (
      <p className="staging-empty-search" role="status">
        {t('ui.stagingArea.noMatchingFiles')}
      </p>
    );
  }
  if (Object.values(status).some((entries) => entries.length > 0)) return null;
  return (
    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
      {isConflictOnly
        ? t('generated.components.staging_area.stagingarea.no_open_conflicts_a3f846f5')
        : t('generated.components.staging_area.stagingarea.working_tree_is_clean_7d0c725c')}
    </div>
  );
}

export const StagingArea: React.FC<StagingAreaProps> = (props) => {
  const {
    repoPath,
    onRepoChanged,
    onCommitsCreated,
    onOpenDiff,
    onSelectFileInspect,
    selectedFile,
    onOpenConflictResolver,
    onCloseConflictResolver,
    headProblemNotice,
    viewMode = 'default',
    initialConflictPath = null,
    settings,
  } = props;
  const { t } = useI18n();
  const { setConfirmDialog, setInputDialog } = useUIContext();
  const { onUpdateSettings } = useSettingsContext();
  const setToast = useAppToastSetter();
  const [stashRefreshTrigger, setStashRefreshTrigger] = useState(0);

  const isConflictOnly = viewMode === 'conflictOnly';
  const triggerStashRefresh = useCallback(() => {
    setStashRefreshTrigger((value) => value + 1);
  }, []);

  const { isBareRepository, ...sharedInputs } = sharedWorkingTreeInputs(props);

  const baseFileOps = useFileOperations({
    repoPath,
    setToast,
    setConfirmDialog,
    setInputDialog,
    onRepoChanged,
    onStashChanged: triggerStashRefresh,
    onOpenDiff,
    ...sharedInputs,
  });
  const untrack = useUntrackFiles({
    repoPath,
    canExecute: !baseFileOps.isMutating,
    onChanged: async () => {
      onRepoChanged?.();
      await baseFileOps.refresh();
    },
  });
  const fileOps = { ...baseFileOps, isMutating: baseFileOps.isMutating || untrack.busy === 'execute' };

  const commitForm = useCommitForm({
    repoPath,
    status: fileOps.status,
    setToast,
    refresh: fileOps.refresh,
    onRepoChanged,
    onCommitsCreated,
    settings,
    setConfirmDialog,
    onUpdateSettings,
  });

  const aiCommit = useAiCommit({
    repoPath,
    status: fileOps.status,
    setToast,
    refresh: fileOps.refresh,
    onRepoChanged,
    onCommitsCreated,
  });

  const conflicts = useConflictResolver({
    repoPath,
    status: headProblemNotice ? null : fileOps.status,
    setToast,
    setConfirmDialog,
    git: fileOps.git,
    refresh: fileOps.refresh,
    onRepoChanged,
    initialConflictPath,
    isConflictOnly,
    onOpenConflictResolver,
    onCloseConflictResolver,
  });

  const aiCommitMessageStyleLabel = useMemo(() => {
    return getCommitMessageStyleLabel(settings.aiCommitMessageStyle, t);
  }, [settings.aiCommitMessageStyle, t]);

  const openAiCommitMessageDialog = useAiCommitMessageDialog({
    aiCommit,
    commitForm,
    setInputDialog,
  });

  const { visibleFiles } = fileOps;

  const keepConflictDraft = isConflictOnly && (conflicts.isConflictEditorDirty || conflicts.conflictEditor?.isSaving);
  if (!repoPath) return null;
  if (headProblemNotice && !keepConflictDraft) return headProblemNotice;
  const status = fileOps.status ?? (keepConflictDraft ? visibleFiles : null);
  if (!status) {
    return (
      <>
        <div style={{ color: 'var(--text-secondary)', padding: '16px' }}>{t('generated.components.staging_area.stagingarea.loading_status_bff97099')}</div>
        <UntrackFilesDialog model={untrack} />
      </>
    );
  }

  const hasOpenConflicts = status.conflicts.length > 0;
  // Generating text from notes does not change the Git index. Only the commit
  // fields need to wait for that result; staging can continue independently.
  const isStagingDisabled = hasOpenConflicts || fileOps.isMutating || commitForm.isCommitting || aiCommit.isAiCommitting || aiCommit.isAiJobRunning;
  const isCommitInputDisabled = isStagingDisabled || aiCommit.isAiMessageGenerating;

  const visibleStaged = visibleFiles.staged;
  const visibleUnstaged = visibleFiles.unstaged;
  const visibleUntracked = visibleFiles.untracked;
  const visibleConflicts = visibleFiles.conflicts;
  const totalConflictBlocksInView = visibleConflicts.reduce((sum, file) => sum + conflicts.blockCountForPath(file.path), 0);
  const sequencerActionProps = getSequencerActionProps(conflicts.sequencerOperation, {
    onMergeContinue: conflicts.mergeContinue,
    onMergeAbort: conflicts.mergeAbort,
    onRebaseContinue: conflicts.rebaseContinue,
    onRebaseAbort: conflicts.rebaseAbort,
    onCherryPickContinue: conflicts.cherryPickContinue,
    onCherryPickAbort: conflicts.cherryPickAbort,
  });
  const getSectionFlex = (itemCount: number) => `${Math.max(1, Math.min(itemCount, 8))} 1 0`;
  const stagingSections = (
    <>
      <ConflictResolverPanel
        visibleConflicts={visibleConflicts}
        isConflictOnly={isConflictOnly}
        onOpenConflictResolver={onOpenConflictResolver}
        isConflictBlockCountPending={conflicts.isConflictBlockCountPending}
        totalConflictBlocksInView={totalConflictBlocksInView}
        conflictEditor={conflicts.conflictEditor}
        isConflictEditorLoading={conflicts.isConflictEditorLoading}
        blockCountForPath={conflicts.blockCountForPath}
        openConflictEditor={conflicts.openConflictEditor}
        reloadActiveConflictEditor={conflicts.reloadActiveConflictEditor}
        applyConflictChoiceToAll={conflicts.applyConflictChoiceToAll}
        markConflictResolvedAndSync={conflicts.markConflictResolvedAndSync}
        resolveConflictByDeletion={conflicts.resolveConflictByDeletion}
        hasPreviousConflictTarget={conflicts.hasPreviousConflictTarget}
        hasNextConflictTarget={conflicts.hasNextConflictTarget}
        navigateToPreviousConflict={conflicts.navigateToPreviousConflict}
        navigateToNextConflict={conflicts.navigateToNextConflict}
        isStructuredConflictViewLocked={conflicts.isStructuredConflictViewLocked}
        activeConflictFileIndex={conflicts.activeConflictFileIndex}
        conflictPaths={conflicts.conflictPaths}
        conflictBlocks={conflicts.conflictBlocks}
        selectedConflictBlock={conflicts.selectedConflictBlock}
        safeSelectedConflictBlockIndex={conflicts.safeSelectedConflictBlockIndex}
        applyConflictChoiceToSelected={conflicts.applyConflictChoiceToSelected}
        resetConflictEditorDraft={conflicts.resetConflictEditorDraft}
        saveConflictEditor={conflicts.saveConflictEditor}
        isConflictEditorDirty={conflicts.isConflictEditorDirty}
        conflictManualScrollRef={conflicts.conflictManualScrollRef}
        onConflictEditorContentChange={conflicts.onConflictEditorContentChange}
        showOperationActions={conflicts.sequencerOperation !== null}
        isGitActionRunning={fileOps.isMutating}
        sectionFlex={isConflictOnly ? undefined : getSectionFlex(visibleConflicts.length)}
        {...sequencerActionProps}
      />

      {!isConflictOnly && (
        <StagingFileSections
          key={normalizeRepoPathKey(repoPath)}
          visibleStaged={visibleStaged}
          visibleUnstaged={visibleUnstaged}
          visibleUntracked={visibleUntracked}
          fileOps={fileOps}
          onSelectFileInspect={onSelectFileInspect}
          selectedFile={selectedFile}
        />
      )}
    </>
  );

  return (
    <div data-tutorial="staging" aria-busy={fileOps.isMutating} className={`staging-container${isConflictOnly ? ' staging-container--conflict' : ''}`}>
      {!isConflictOnly && (
        <StagingToolbar
          searchQuery={fileOps.searchQuery}
          setSearchQuery={fileOps.setSearchQuery}
          onStageAll={fileOps.stageAll}
          canStageAll={canStageAllChanges(status, isBareRepository, isStagingDisabled)}
          hasConflicts={hasOpenConflicts}
        />
      )}

      <div className="staging-files">
        {isBareRepository ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {t('generated.components.staging_area.stagingarea.bare_repository_no_working_tree_a1b2c3d4')}
          </div>
        ) : (
          <>
            <StagingEmptyState status={status} visibleFiles={visibleFiles} isConflictOnly={isConflictOnly} isFiltering={fileOps.isFiltering} />
            {isConflictOnly ? stagingSections : <div className="staging-file-sections">{stagingSections}</div>}
          </>
        )}
      </div>

      {!isBareRepository && !isConflictOnly && (
        <StashPanel repoPath={repoPath} onRepoChanged={onRepoChanged} setInputDialog={setInputDialog} refreshTrigger={stashRefreshTrigger} />
      )}

      {!isBareRepository && !isConflictOnly && (
        <StagingCommitPanel
          repoPath={repoPath}
          status={status}
          fileOps={fileOps}
          commitForm={commitForm}
          aiCommit={aiCommit}
          hasOpenConflicts={hasOpenConflicts}
          isCommitInputDisabled={isCommitInputDisabled}
          aiConfigEnabled={Boolean(settings.aiAutoCommitEnabled)}
          aiCommitMessageStyleLabel={aiCommitMessageStyleLabel}
          openAiCommitMessageDialog={openAiCommitMessageDialog}
        />
      )}

      <StagingContextMenu contextMenu={fileOps.contextMenu} fileOps={fileOps} onUntrackFiles={untrack.open} />
      <UntrackFilesDialog model={untrack} />
    </div>
  );
};
