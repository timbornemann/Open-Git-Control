import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as path from 'path';

export const repositoryPathKey = (value: string): string => {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
};

/**
 * Renderer supplied repository paths are context only, never authority. Keep
 * repository-scoped IPC operations pinned to the repository selected by the
 * main process.
 */
export function requireActiveRepositoryPath(requestedRepoPath: unknown, activeRepoPath: string | null | undefined, action?: string): string {
  const activePath = String(activeRepoPath || '').trim();
  if (!activePath) {
    const requested = String(requestedRepoPath || '').trim();
    if (requested) {
      const key = action ? 'authorization.noActiveForAction' : 'authorization.noActive';
      throw new NativeMessageError(key, { requested: JSON.stringify(requested), action: JSON.stringify(action || '') });
    }
    const key = action ? 'authorization.noPathsForAction' : 'authorization.noPaths';
    throw new NativeMessageError(key, { action: JSON.stringify(action || '') });
  }

  const requestedPath = String(requestedRepoPath || activePath).trim();
  const activeKey = repositoryPathKey(activePath);
  const requestedKey = repositoryPathKey(requestedPath);
  // Older saved entries (and folder-picker selections) may point at a
  // subdirectory while Git canonicalizes the backend path to the repository
  // root. A descendant still identifies this same active repository and grants
  // no authority outside that root.
  const relativeToActive = path.relative(activeKey, requestedKey);
  const escapesActiveRepository = relativeToActive === '..' || relativeToActive.startsWith(`..${path.sep}`) || path.isAbsolute(relativeToActive);
  const identifiesActiveRepository = requestedKey === activeKey || (relativeToActive.length > 0 && !escapesActiveRepository);
  if (!requestedPath || !identifiesActiveRepository) {
    const key = action ? 'authorization.differentForAction' : 'authorization.different';
    throw new NativeMessageError(key, { requested: JSON.stringify(requestedPath), active: JSON.stringify(activePath), action: JSON.stringify(action || '') });
  }

  return activePath;
}
