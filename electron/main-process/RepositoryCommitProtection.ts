import { nativeText, NativeMessageError } from '../../src/shared/nativeTranslation';
import { repositoryPathKey } from './activeRepositoryAuthorization';
import { repositoryCommonDirectory } from '../git/RepositoryCommonDirectory';

const locks = new Set<string>();
const aliases = new Map<string, string>();
export const COMMIT_PROTECTION_BUSY_ERROR = nativeText('en', 'protection.busy');
const keyFor = (repoPath: string) => repositoryPathKey(repositoryCommonDirectory(repoPath) || repoPath);

export function beginCommitProtection(repoPath: string): (() => void) | null {
  const key = keyFor(repoPath);
  aliases.set(repositoryPathKey(repoPath), key);
  if (locks.has(key)) return null;
  locks.add(key);
  return () => {
    locks.delete(key);
  };
}

/** Background maintenance must not probe an offline filesystem just to inspect active locks. */
export function isCommitProtectionBusy(repoPath: string, commonDir?: string): boolean {
  const alias = repositoryPathKey(repoPath);
  return locks.has(aliases.get(alias) || alias) || Boolean(commonDir && locks.has(repositoryPathKey(commonDir)));
}

export function ensureCommitProtectionIsIdle(repoPath: string): void {
  if (locks.has(keyFor(repoPath))) throw new NativeMessageError('protection.busy');
}
