import { isSameOrDescendantPath } from './workingDirectoryToolTransforms';

type WorkingDirectoryMutationScope = { repoPath: string; paths: readonly string[] | 'all' };

export type WorkingDirectoryNavigationTarget =
  | { kind: 'file'; path: string; identity?: string; view?: 'text' | 'diff' }
  | { kind: 'view'; label: string }
  | { kind: 'repository'; path: string }
  | ({ kind: 'mutation' } & WorkingDirectoryMutationScope);

export const workingDirectoryMutationAffectsFile = (target: WorkingDirectoryMutationScope, repoPath: string, path: string) =>
  target.repoPath === repoPath && (target.paths === 'all' || target.paths.some((entry) => isSameOrDescendantPath(path, entry)));

export type WorkingDirectoryNavigationGuard = (
  target: WorkingDirectoryNavigationTarget | ({ kind: 'invalidation' } & WorkingDirectoryMutationScope),
  proceed: () => void,
  cancel?: () => void,
  isCurrentRequest?: () => boolean,
) => void;

let activeGuard: WorkingDirectoryNavigationGuard | null = null;
let isProceeding = false;
let activeRequest: { cancel: () => void } | null = null;

/** Automatic invalidation must preserve drafts created while a filesystem operation was in flight, as well as any pending navigation dialog. */
export const invalidateCleanWorkingDirectoryEntries = (repoPath: string, paths: readonly string[], onEntryInvalidated: (path: string) => void): void => {
  if (!paths.length) return;
  const invalidate = () => paths.forEach((path) => onEntryInvalidated(path));
  if (activeGuard) activeGuard({ kind: 'invalidation', repoPath, paths }, invalidate);
  else invalidate();
};

export const runWorkingDirectoryNavigationAction = (action: () => void): void => {
  const wasProceeding = isProceeding;
  isProceeding = true;
  try {
    action();
  } finally {
    isProceeding = wasProceeding;
  }
};

export const setActiveWorkingDirectoryNavigationGuard = (guard: WorkingDirectoryNavigationGuard | null): void => {
  activeGuard = guard;
  if (!guard && activeRequest) activeRequest.cancel();
};

export const requestWorkingDirectoryNavigation = (target: WorkingDirectoryNavigationTarget, proceed: () => void, cancel?: () => void): void => {
  if (!activeGuard || isProceeding) {
    proceed();
    return;
  }
  activeRequest?.cancel();
  const request = {
    cancel: () => {
      if (activeRequest !== request) return;
      activeRequest = null;
      cancel?.();
    },
  };
  activeRequest = request;
  activeGuard(
    target,
    () => {
      if (activeRequest !== request) return;
      activeRequest = null;
      runWorkingDirectoryNavigationAction(() => {
        proceed();
      });
    },
    request.cancel,
    () => activeRequest === request,
  );
};

export const confirmWorkingDirectoryNavigation = (target: WorkingDirectoryNavigationTarget): Promise<boolean> =>
  new Promise<boolean>((resolve) => {
    requestWorkingDirectoryNavigation(
      target,
      () => resolve(true),
      () => resolve(false),
    );
  });

export const resetWorkingDirectoryNavigationGuardForTests = (): void => {
  activeGuard = null;
  isProceeding = false;
  activeRequest?.cancel();
  activeRequest = null;
};
