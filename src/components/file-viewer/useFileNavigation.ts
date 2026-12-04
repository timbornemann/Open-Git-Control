import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useUIContext } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type { RepositoryFileContextDto } from '@/shared/ipc/repositoryFiles';
import type { WorkingDirectoryNavigationGuard, WorkingDirectoryNavigationTarget } from '@/components/working-directory/workingDirectoryNavigationGuard';
import { runWorkingDirectoryNavigationAction, workingDirectoryMutationAffectsFile } from '@/components/working-directory/workingDirectoryNavigationGuard';
import { editorDraftNavigationDialog } from '@/components/working-directory/editorDraftNavigationDialog';
import { fileViewerIdentity } from './fileViewerRequest';

export function useFileNavigation({
  context,
  isDirty,
  save,
  discard,
  onClose,
  onCloseRequestChange,
  onNavigationGuardChange,
}: {
  context: RepositoryFileContextDto;
  isDirty: () => boolean;
  save: () => Promise<boolean>;
  discard: () => void;
  onClose: () => void;
  onCloseRequestChange?: (request: (() => void) | null) => void;
  onNavigationGuardChange?: (guard: WorkingDirectoryNavigationGuard | null) => void;
}) {
  const { setConfirmDialog } = useUIContext();
  const { t } = useI18n();
  const identity = fileViewerIdentity(context);
  const currentIdentity = useMemo(() => ({ identity }), [identity]);
  const identityRef = useRef<typeof currentIdentity | null>(currentIdentity);
  identityRef.current = currentIdentity;
  useLayoutEffect(() => {
    identityRef.current = currentIdentity;
    return () => {
      if (identityRef.current === currentIdentity) identityRef.current = null;
    };
  }, [currentIdentity]);
  const guardRef = useRef<WorkingDirectoryNavigationGuard>(() => {});
  const protect = (proceed: () => void, cancel?: () => void, toDiff = false, isCurrentRequest?: () => boolean) => {
    const advance = () => runWorkingDirectoryNavigationAction(proceed);
    if (!isDirty()) {
      advance();
      return;
    }
    setConfirmDialog(
      editorDraftNavigationDialog({
        t,
        toDiff,
        contextItems: [
          { label: t('ui.useFileNavigation.file'), value: context.path },
          { label: t('ui.useFileNavigation.source'), value: context.source },
        ],
        isCurrent: () => identityRef.current === currentIdentity && (isCurrentRequest?.() ?? true),
        save,
        discard,
        proceed: advance,
        cancel,
      }),
    );
  };
  const close = () => protect(onClose);
  const isSameFile = (target: WorkingDirectoryNavigationTarget) =>
    target.kind === 'file' && target.path === context.path && (!target.identity || target.identity === identity);
  guardRef.current = (target, proceed, cancel, isCurrentRequest) => {
    if (target.kind === 'mutation' || target.kind === 'invalidation') {
      if (!isDirty() || context.source !== 'unstaged' || !workingDirectoryMutationAffectsFile(target, context.repoPath, context.path)) proceed();
      else if (target.kind === 'mutation') protect(proceed, cancel, false, isCurrentRequest);
      else cancel?.();
    } else if (isSameFile(target)) {
      if (target.kind === 'file' && target.view === 'diff') protect(proceed, cancel, true, isCurrentRequest);
      else proceed();
    } else protect(proceed, cancel, false, isCurrentRequest);
  };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    onCloseRequestChange?.(() => closeRef.current());
    onNavigationGuardChange?.((...args) => guardRef.current(...args));
    return () => {
      onCloseRequestChange?.(null);
      onNavigationGuardChange?.(null);
    };
  }, [onCloseRequestChange, onNavigationGuardChange, identity]);
  return { close, protectNavigation: (proceed: () => void) => protect(proceed), protectDiff: (proceed: () => void) => protect(proceed, undefined, true) };
}
