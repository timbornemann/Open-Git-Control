import { useEffect, useRef } from 'react';
import { useI18n } from '@/i18n';
import { editorDraftNavigationDialog } from '@/components/working-directory/editorDraftNavigationDialog';
import {
  setActiveWorkingDirectoryNavigationGuard,
  workingDirectoryMutationAffectsFile,
  type WorkingDirectoryNavigationGuard,
} from '@/components/working-directory/workingDirectoryNavigationGuard';
import type { ConfirmDialogState, ConflictEditorState } from './types';

export function useConflictDraftNavigation(
  repoPath: string | null,
  editor: ConflictEditorState | null,
  setConfirmDialog: (dialog: ConfirmDialogState) => void,
  save: () => Promise<boolean>,
  discard: () => void,
) {
  const { t } = useI18n();
  const guard = useRef<WorkingDirectoryNavigationGuard>(() => {});
  const saveLatestDraft = useRef(save);
  saveLatestDraft.current = save;
  const path = editor?.filePath;
  guard.current = (target, proceed, cancel, isCurrentRequest) => {
    if (
      !editor ||
      !repoPath ||
      ((target.kind === 'mutation' || target.kind === 'invalidation') && !workingDirectoryMutationAffectsFile(target, repoPath, editor.filePath))
    ) {
      proceed();
      return;
    }
    if (editor.isSaving) {
      cancel?.();
      return;
    }
    if (editor.content === editor.originalContent) {
      proceed();
      return;
    }
    if (target.kind === 'invalidation') {
      cancel?.();
      return;
    }
    const contextItems = [{ label: t('ui.useConflictResolver.currentFile'), value: editor.filePath }];
    if (target.kind === 'file' && target.path !== editor.filePath) contextItems.push({ label: t('ui.useConflictResolver.targetFile'), value: target.path });
    setConfirmDialog(
      editorDraftNavigationDialog({
        t,
        contextItems,
        isCurrent: isCurrentRequest ?? (() => true),
        save: () => saveLatestDraft.current(),
        discard,
        proceed,
        cancel,
      }),
    );
  };
  useEffect(() => {
    if (!repoPath || !path) return;
    setActiveWorkingDirectoryNavigationGuard((...args) => guard.current(...args));
    return () => setActiveWorkingDirectoryNavigationGuard(null);
  }, [repoPath, path]);
}
