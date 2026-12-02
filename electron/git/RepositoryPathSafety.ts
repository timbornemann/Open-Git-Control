import { fieldArgument, nativeField, type NativeField } from '../nativeField';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'fs';
import * as path from 'path';

const CONTROL_CHARACTERS = /[\0\r\n]/;

// Backslash is a directory separator on Windows but a legal filename character
// on POSIX. Only fold it to a forward slash on platforms where Git/the OS
// actually treat it as a separator, otherwise ` a\b ` names get mangled.
const BACKSLASH_IS_SEPARATOR = process.platform === 'win32';

/**
 * Validates a path supplied by the renderer before it is used as a Git
 * pathspec or as a working-tree path. Callers that use the value as a Git
 * pathspec must wrap it with toLiteralPathspec; a real filename may itself
 * legitimately start with pathspec-looking text such as `:(glob)`.
 *
 * Leading and trailing whitespace is preserved: ` target.txt` and `target.txt`
 * are distinct files in Git, so trimming would silently redirect reads/writes
 * to the wrong path.
 */
export function normalizeRepositoryRelativePath(value: unknown, label: NativeField = nativeField('filePath')): string {
  const rawPath = typeof value === 'string' ? value : value == null ? '' : String(value);
  if (rawPath.length === 0) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelRequired', { label: fieldArgument(label) });
  }

  const normalizedPath = BACKSLASH_IS_SEPARATOR ? rawPath.replace(/\\/g, '/') : rawPath;
  const segments = normalizedPath.split('/');
  if (
    path.isAbsolute(rawPath) ||
    path.win32.isAbsolute(rawPath) ||
    normalizedPath.startsWith('/') ||
    segments.includes('..') ||
    CONTROL_CHARACTERS.test(rawPath)
  ) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelMustRepositoryRelative', { label: fieldArgument(label) });
  }

  return normalizedPath;
}

export function toLiteralPathspec(value: unknown, label: NativeField = nativeField('pathspec')): string {
  return `:(literal)${normalizeRepositoryRelativePath(value, label)}`;
}

export const isInside = (rootPath: string, targetPath: string, allowRoot = false): boolean => {
  const relative = path.relative(rootPath, targetPath);
  if (relative === '') return allowRoot;
  return !relative.startsWith('..') && !path.isAbsolute(relative);
};

export const assertOutsideGitMetadata = (relativePath: string, label: NativeField): void => {
  const segments = relativePath.replace(/\\/g, '/').split('/');
  // Win32 strips trailing dots/spaces and supports NTFS alternate-stream
  // suffixes. Treat those aliases as `.git` as well so a create operation
  // cannot bypass the metadata boundary before the target exists.
  const aliasesGitMetadata = (segment: string) => {
    const normalized = segment.toLowerCase().replace(/[. ]+$/g, '');
    return normalized === '.git' || normalized.startsWith('.git:');
  };
  if (segments.some(aliasesGitMetadata)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelCannotAccessGitMetadata', { label: fieldArgument(label) });
  }
};

/**
 * Windows also reaches `.git` through its 8.3 short name (for example
 * `GIT~1`, or a hashed form after collisions). fs.realpathSync keeps such
 * aliases, while the native resolver returns the long names, so the metadata
 * boundary is re-checked on the native path of an existing location.
 */
const assertNativePathOutsideGitMetadata = (physicalRepoPath: string, existingPath: string, label: NativeField): void => {
  if (process.platform !== 'win32') return;
  const relative = path.relative(fs.realpathSync.native(physicalRepoPath), fs.realpathSync.native(existingPath));
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }
  assertOutsideGitMetadata(relative, label);
};

/**
 * Resolves a repository-relative, existing path through all symlinks and
 * rejects targets outside of the physical repository root.
 */
export function resolveExistingRepositoryPath(repoPath: string, relativePath: unknown, label: NativeField = nativeField('filePath')): string {
  const normalizedPath = normalizeRepositoryRelativePath(relativePath, label);
  assertOutsideGitMetadata(normalizedPath, label);
  const physicalRepoPath = fs.realpathSync(repoPath);
  const candidatePath = path.resolve(physicalRepoPath, normalizedPath);
  const physicalTargetPath = fs.realpathSync(candidatePath);

  if (!isInside(physicalRepoPath, physicalTargetPath)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }
  assertOutsideGitMetadata(path.relative(physicalRepoPath, physicalTargetPath), label);
  assertNativePathOutsideGitMetadata(physicalRepoPath, physicalTargetPath, label);

  return physicalTargetPath;
}

/**
 * Resolves an existing repository path while rejecting every symbolic-link or
 * junction component. Text editors and previews must operate on the Git path
 * the user selected, never on a different in-repository target reached through
 * filesystem indirection.
 */
export function resolveExistingRepositoryPathWithoutSymlinks(repoPath: string, relativePath: unknown, label: NativeField = nativeField('filePath')): string {
  const normalizedPath = normalizeRepositoryRelativePath(relativePath, label);
  assertOutsideGitMetadata(normalizedPath, label);
  const physicalRepoPath = fs.realpathSync(repoPath);
  const candidatePath = path.resolve(physicalRepoPath, normalizedPath);

  if (!isInside(physicalRepoPath, candidatePath)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }

  let currentPath = physicalRepoPath;
  for (const segment of normalizedPath.split('/')) {
    if (!segment || segment === '.') continue;
    currentPath = path.join(currentPath, segment);
    if (fs.lstatSync(currentPath).isSymbolicLink()) {
      throw new NativeMessageError('backend.repositoryPathSafety.labelCannotAccessedThroughSymbolicLink', { label: fieldArgument(label) });
    }
  }

  const physicalTargetPath = fs.realpathSync(candidatePath);
  if (!isInside(physicalRepoPath, physicalTargetPath)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }
  assertOutsideGitMetadata(path.relative(physicalRepoPath, physicalTargetPath), label);
  assertNativePathOutsideGitMetadata(physicalRepoPath, physicalTargetPath, label);
  return physicalTargetPath;
}

/** Resolves a create target while rejecting symlink/junction parent aliases. */
export function resolveRepositoryPathForCreateWithoutSymlinks(repoPath: string, relativePath: unknown, label: NativeField = nativeField('filePath')): string {
  const normalizedPath = normalizeRepositoryRelativePath(relativePath, label);
  assertOutsideGitMetadata(normalizedPath, label);
  const physicalRepoPath = fs.realpathSync(repoPath);
  const candidatePath = path.resolve(physicalRepoPath, normalizedPath);
  if (!isInside(physicalRepoPath, candidatePath)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }

  let currentPath = physicalRepoPath;
  for (const segment of normalizedPath.split('/')) {
    if (!segment || segment === '.') continue;
    currentPath = path.join(currentPath, segment);
    try {
      if (fs.lstatSync(currentPath).isSymbolicLink()) {
        throw new NativeMessageError('backend.repositoryPathSafety.labelCannotAccessedThroughSymbolicLink', { label: fieldArgument(label) });
      }
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') break;
      throw error;
    }
  }
  return resolveRepositoryPathForCreate(physicalRepoPath, normalizedPath, label);
}

/**
 * Resolves a possibly not-yet-existing path while checking the closest
 * existing parent. This is required for safe creation inside a repository.
 */
export function resolveRepositoryPathForCreate(repoPath: string, relativePath: unknown, label: NativeField = nativeField('filePath')): string {
  const normalizedPath = normalizeRepositoryRelativePath(relativePath, label);
  assertOutsideGitMetadata(normalizedPath, label);
  const physicalRepoPath = fs.realpathSync(repoPath);
  const candidatePath = path.resolve(physicalRepoPath, normalizedPath);

  let existingParent = candidatePath;
  while (!fs.existsSync(existingParent)) {
    const parent = path.dirname(existingParent);
    if (parent === existingParent) {
      throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
    }
    existingParent = parent;
  }

  const physicalParent = fs.realpathSync(existingParent);
  if (!isInside(physicalRepoPath, physicalParent, true)) {
    throw new NativeMessageError('backend.repositoryPathSafety.labelOutsideCurrentRepository', { label: fieldArgument(label) });
  }
  assertOutsideGitMetadata(path.relative(physicalRepoPath, physicalParent), label);
  assertNativePathOutsideGitMetadata(physicalRepoPath, physicalParent, label);

  return candidatePath;
}
