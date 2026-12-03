import { nativeField, type NativeField } from '../../../nativeField';
import { handleNativeRequest } from '../../handleNativeRequest';
import { nativeErrorMessage } from '../../nativeMessage';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import type { GitService } from '../../../GitService';
import { requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { createZipArchive, type ZipArchiveEntry } from '../../zipArchive';
import { assertWindowsWorkingDirectoryAccess, createWorkingDirectoryEntrySafely } from './workingDirectoryFileCreation';
import { registerWorkingDirectorySearchHandlers } from './workingDirectorySearch';
import { assertIndependentPaths, pathExists, pathKey } from './workingDirectoryAsyncFs';
import { withWorkingDirectoryWrite } from './workingDirectoryWrite';

type WorkingDirectoryPathResolver = (repoPath: string, value: unknown, label: NativeField, allowMissing?: boolean) => string | Promise<string>;
type RegisterWorkingDirectoryToolsHandlersDeps = {
  gitService: GitService;
  workingDirectoryPath: WorkingDirectoryPathResolver;
  ensureWriteAllowed?: (repoPath: string) => void;
};

type ResolvedMove = {
  sourcePath: string;
  targetPath: string;
  temporaryPath: string;
  sourceIsDirectory: boolean;
  identity: Pick<fs.BigIntStats, 'dev' | 'ino'>;
  location: 'source' | 'temporary' | 'target';
};

const asPath = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value));
const isSameOrWithin = (candidate: string, parent: string): boolean => {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
};
const temporarySibling = (value: string, purpose: string): string =>
  path.join(path.dirname(value), `.${path.basename(value)}.ogc-${purpose}-${process.pid}-${randomUUID()}`);

const removeCreatedFolders = async (createdFolders: string[]): Promise<void> => {
  for (const folderPath of [...createdFolders].reverse()) {
    try {
      await fs.promises.rmdir(folderPath);
    } catch {
      // A non-empty folder must never be removed during rollback.
    }
  }
};

const rollbackMoves = async (moves: ResolvedMove[]): Promise<string[]> => {
  const unrestored: string[] = [];
  const undoRename = async (move: ResolvedMove, from: string, to: string): Promise<boolean> => {
    try {
      const current = await fs.promises.lstat(from, { bigint: true });
      if (current.dev === move.identity.dev && current.ino === move.identity.ino && !(await pathExists(to))) {
        await fs.promises.rename(from, to);
        return true;
      }
    } catch {
      // Report the last known location and continue restoring the other entries.
    }
    unrestored.push(from);
    return false;
  };

  // A published target may be another move's source. Vacate all targets first.
  for (const move of moves) {
    if (move.location === 'target' && (await undoRename(move, move.targetPath, move.temporaryPath))) move.location = 'temporary';
  }
  for (const move of moves) {
    if (move.location === 'temporary' && (await undoRename(move, move.temporaryPath, move.sourcePath))) move.location = 'source';
  }
  return unrestored;
};

const applyMoves = async (
  repoPath: string,
  rawMoves: unknown,
  createParentFolders: boolean,
  workingDirectoryPath: WorkingDirectoryPathResolver,
  ensureContext: () => void,
): Promise<void> => {
  if (!Array.isArray(rawMoves) || rawMoves.length === 0) throw new NativeMessageError('backend.workingDirectoryTools.leastOneMoveRequired');
  if (rawMoves.length > 5000) throw new NativeMessageError('backend.workingDirectoryTools.tooManyEntriesWereSelected');
  const moves: ResolvedMove[] = [];
  for (const [index, rawMove] of rawMoves.entries()) {
    const candidate = rawMove && typeof rawMove === 'object' ? (rawMove as Record<string, unknown>) : {};
    const sourcePath = await workingDirectoryPath(repoPath, candidate.sourcePath, nativeField('sourcePathAt', { index: index + 1 }));
    const targetPath = await workingDirectoryPath(repoPath, candidate.targetPath, nativeField('targetPathAt', { index: index + 1 }), true);
    const sourceStats = await fs.promises.lstat(sourcePath, { bigint: true });
    if (sourceStats.isSymbolicLink()) throw new NativeMessageError('backend.workingDirectoryTools.symbolicLinksCannotMovedBatchTools');
    await assertWindowsWorkingDirectoryAccess(sourcePath);
    moves.push({
      sourcePath,
      targetPath,
      sourceIsDirectory: sourceStats.isDirectory(),
      identity: { dev: sourceStats.dev, ino: sourceStats.ino },
      location: 'source',
      temporaryPath: temporarySibling(sourcePath, 'move'),
    });
  }

  const sourceKeys = new Set<string>();
  const targetKeys = new Set<string>();
  for (const move of moves) {
    const source = pathKey(move.sourcePath);
    const target = pathKey(move.targetPath);
    if (sourceKeys.has(source)) throw new NativeMessageError('backend.workingDirectoryTools.sourcePathAppearsMoreThanOnce');
    if (targetKeys.has(target)) throw new NativeMessageError('backend.workingDirectoryTools.twoEntriesWouldReceiveSameTargetPath');
    sourceKeys.add(source);
    targetKeys.add(target);
    if (move.sourceIsDirectory && isSameOrWithin(move.targetPath, move.sourcePath))
      throw new NativeMessageError('backend.workingDirectoryTools.folderCannotMovedInsideItself');
  }
  assertIndependentPaths(moves.map((move) => move.sourcePath));
  const movedDirectories = new Set(moves.filter((move) => move.sourceIsDirectory).map((move) => pathKey(move.sourcePath)));
  for (const move of moves) {
    if ((await pathExists(move.targetPath)) && !sourceKeys.has(pathKey(move.targetPath)))
      throw new NativeMessageError('backend.workingDirectoryTools.targetAlreadyExistsValue', { value: path.basename(move.targetPath) });
    let parent = path.dirname(move.targetPath);
    while (true) {
      if (movedDirectories.has(pathKey(parent))) throw new NativeMessageError('backend.workingDirectoryTools.targetFolderCannotMovedAsPartSameOperation');
      const next = path.dirname(parent);
      if (next === parent) break;
      parent = next;
    }
  }

  const createdFolders: string[] = [];
  try {
    for (const parentFolder of [...new Set(moves.map((move) => path.dirname(move.targetPath)))]) {
      if (await pathExists(parentFolder)) {
        if (!(await fs.promises.stat(parentFolder)).isDirectory()) throw new NativeMessageError('backend.workingDirectoryTools.targetParentNotFolder');
        await assertWindowsWorkingDirectoryAccess(parentFolder);
        continue;
      }
      if (!createParentFolders || !(await pathExists(path.dirname(parentFolder))))
        throw new NativeMessageError('backend.repositoryFiles.targetFolderDoesNotExist');
      ensureContext();
      await createWorkingDirectoryEntrySafely(parentFolder, 'folder');
      createdFolders.push(parentFolder);
    }

    for (const move of moves) {
      ensureContext();
      await fs.promises.rename(move.sourcePath, move.temporaryPath);
      move.location = 'temporary';
    }

    for (const move of moves) {
      ensureContext();
      await fs.promises.rename(move.temporaryPath, move.targetPath);
      move.location = 'target';
      await assertWindowsWorkingDirectoryAccess(move.targetPath);
    }
  } catch (error) {
    const unrestored = await rollbackMoves(moves);
    await removeCreatedFolders(createdFolders);
    if (unrestored.length) {
      throw new NativeMessageError('backend.workingDirectoryTools.rollbackIncomplete', {
        error: error instanceof Error ? error : String(error),
        paths: unrestored.join('\n'),
      });
    }
    throw error;
  }
};

const scanEmptyFolder = async (folderPath: string, relativePath: string, includeSelf: boolean): Promise<{ empty: boolean; paths: string[] }> => {
  const nestedPaths: string[] = [];
  let containsContent = false;
  if ((await fs.promises.lstat(folderPath)).isSymbolicLink()) throw new NativeMessageError('backend.workingDirectoryTools.symbolicLinksCannotScannedAsFolders');
  for (const entry of await fs.promises.readdir(folderPath, { withFileTypes: true })) {
    if (entry.name.toLowerCase() === '.git') {
      containsContent = true;
      continue;
    }
    const childPath = path.join(folderPath, entry.name);
    if (!entry.isDirectory() || entry.isSymbolicLink()) {
      containsContent = true;
      continue;
    }
    const childRelativePath = relativePath ? `${relativePath}/${entry.name}` : entry.name;
    const child = await scanEmptyFolder(childPath, childRelativePath, true);
    if (!child.empty) containsContent = true;
    nestedPaths.push(...child.paths);
  }
  if (!containsContent) return { empty: true, paths: includeSelf ? [relativePath] : nestedPaths };
  return { empty: false, paths: nestedPaths };
};

const deleteEmptyFolderTree = async (folderPath: string, ensureContext: () => void): Promise<void> => {
  if ((await fs.promises.lstat(folderPath)).isSymbolicLink())
    throw new NativeMessageError('backend.workingDirectoryTools.symbolicLinksCannotDeletedAsEmptyFolders');
  for (const entry of await fs.promises.readdir(folderPath, { withFileTypes: true })) {
    const childPath = path.join(folderPath, entry.name);
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.toLowerCase() === '.git') {
      throw new NativeMessageError('backend.workingDirectoryTools.folderNoLongerEmptyValue', { value: path.basename(folderPath) });
    }
    await deleteEmptyFolderTree(childPath, ensureContext);
  }
  ensureContext();
  await fs.promises.rmdir(folderPath);
};

const commonParent = (paths: string[]): string => {
  let current = path.dirname(paths[0]);
  while (!paths.every((candidate) => isSameOrWithin(candidate, current))) {
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return current;
};

const collectZipEntries = async (sourcePath: string, archivePath: string, entries: ZipArchiveEntry[]): Promise<void> => {
  const stats = await fs.promises.lstat(sourcePath);
  if (stats.isSymbolicLink()) throw new NativeMessageError('backend.workingDirectoryTools.symbolicLinksCannotAddedArchive');
  if (stats.isFile()) {
    entries.push({ sourcePath, archivePath, kind: 'file', modifiedAt: stats.mtime });
    if (entries.length > 65535) throw new NativeMessageError('backend.workingDirectoryTools.selectionContainsTooManyFilesZIPArchive');
    return;
  }
  if (!stats.isDirectory()) throw new NativeMessageError('backend.workingDirectoryTools.onlyFilesAndFoldersCanArchived');
  entries.push({ sourcePath: null, archivePath, kind: 'directory', modifiedAt: stats.mtime });
  if (entries.length > 65535) throw new NativeMessageError('backend.workingDirectoryTools.selectionContainsTooManyFilesZIPArchive');
  for (const item of (await fs.promises.readdir(sourcePath, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
    if (item.name.toLowerCase() === '.git') continue;
    await collectZipEntries(path.join(sourcePath, item.name), `${archivePath}/${item.name}`, entries);
  }
};

export function registerWorkingDirectoryToolsHandlers({
  gitService,
  workingDirectoryPath,
  ensureWriteAllowed = () => {},
}: RegisterWorkingDirectoryToolsHandlersDeps): void {
  registerWorkingDirectorySearchHandlers({ gitService });
  handleNativeRequest(
    IpcChannel.GitApplyWorkingDirectoryMoves,
    async (_event: unknown, params: { moves?: unknown; createParentFolders?: unknown } = {}, requestedRepoPath?: unknown) => {
      try {
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitApplyWorkingDirectoryMoves);
        ensureWriteAllowed(repoPath);
        await withWorkingDirectoryWrite(gitService, repoPath, IpcChannel.GitApplyWorkingDirectoryMoves, ensureWriteAllowed, (ensureContext) =>
          applyMoves(repoPath, params.moves, params.createParentFolders === true, workingDirectoryPath, ensureContext),
        );
        return { success: true };
      } catch (error: unknown) {
        return { success: false, error: nativeErrorMessage(error) };
      }
    },
  );

  handleNativeRequest(IpcChannel.GitListWorkingDirectoryFolders, async (_event: unknown, requestedRepoPath?: unknown, rawParentPath?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitListWorkingDirectoryFolders);
      const relativeParentPath = asPath(rawParentPath);
      const folderPath = relativeParentPath
        ? await workingDirectoryPath(repoPath, relativeParentPath, nativeField('parentFolder'))
        : await fs.promises.realpath(repoPath);
      if (!(await fs.promises.stat(folderPath)).isDirectory()) throw new NativeMessageError('backend.workingDirectoryTools.parentPathNotFolder');
      const folders: string[] = [];
      for (const entry of await fs.promises.readdir(folderPath, { withFileTypes: true })) {
        if (entry.name.toLowerCase() === '.git' || !entry.isDirectory() || entry.isSymbolicLink()) continue;
        try {
          await assertWindowsWorkingDirectoryAccess(path.join(folderPath, entry.name));
          folders.push(relativeParentPath ? `${relativeParentPath}/${entry.name}` : entry.name);
        } catch {
          // Inaccessible destinations cannot be offered as move targets.
        }
      }
      folders.sort((left, right) => left.localeCompare(right));
      return { success: true, data: folders };
    } catch (error: unknown) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(IpcChannel.GitFindEmptyWorkingDirectoryFolders, async (_event: unknown, rawFolderPaths: unknown, requestedRepoPath?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitFindEmptyWorkingDirectoryFolders);
      if (!Array.isArray(rawFolderPaths)) throw new NativeMessageError('backend.workingDirectoryTools.folderPathsMustArray');
      const folderPaths = rawFolderPaths.map(asPath);
      const results: string[] = [];
      if (folderPaths.length === 0) results.push(...(await scanEmptyFolder(await fs.promises.realpath(repoPath), '', false)).paths);
      else
        for (const relativePath of folderPaths) {
          const folderPath = await workingDirectoryPath(repoPath, relativePath, nativeField('folderPath'));
          if (!(await fs.promises.stat(folderPath)).isDirectory()) throw new NativeMessageError('backend.workingDirectoryTools.onlyFoldersCanCheckedEmptiness');
          results.push(...(await scanEmptyFolder(folderPath, relativePath, true)).paths);
        }
      return { success: true, data: [...new Set(results)].filter(Boolean) };
    } catch (error: unknown) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(IpcChannel.GitDeleteEmptyWorkingDirectoryFolders, async (_event: unknown, rawFolderPaths: unknown, requestedRepoPath?: unknown) => {
    try {
      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitDeleteEmptyWorkingDirectoryFolders);
      ensureWriteAllowed(repoPath);
      if (!Array.isArray(rawFolderPaths) || rawFolderPaths.length === 0)
        throw new NativeMessageError('backend.workingDirectoryTools.leastOneEmptyFolderRequired');
      await withWorkingDirectoryWrite(gitService, repoPath, IpcChannel.GitDeleteEmptyWorkingDirectoryFolders, ensureWriteAllowed, async (ensureContext) => {
        const paths: string[] = [];
        for (const relativePath of rawFolderPaths) paths.push(await workingDirectoryPath(repoPath, relativePath, nativeField('folderPath')));
        for (const folderPath of paths.sort((left, right) => right.length - left.length)) await deleteEmptyFolderTree(folderPath, ensureContext);
      });
      return { success: true };
    } catch (error: unknown) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(
    IpcChannel.GitCreateWorkingDirectoryArchive,
    async (_event: unknown, params: { sourcePaths?: unknown; targetPath?: unknown } = {}, requestedRepoPath?: unknown) => {
      let temporaryPath: string | null = null;
      try {
        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitCreateWorkingDirectoryArchive);
        ensureWriteAllowed(repoPath);
        return await withWorkingDirectoryWrite(gitService, repoPath, IpcChannel.GitCreateWorkingDirectoryArchive, ensureWriteAllowed, async (ensureContext) => {
          if (!Array.isArray(params.sourcePaths) || params.sourcePaths.length === 0)
            throw new NativeMessageError('backend.workingDirectoryTools.leastOneArchiveSourceRequired');
          const sourcePaths: string[] = [];
          for (const sourcePath of params.sourcePaths) sourcePaths.push(await workingDirectoryPath(repoPath, sourcePath, nativeField('archiveSource')));
          const targetPath = await workingDirectoryPath(repoPath, params.targetPath, nativeField('archivePath'), true);
          if (await pathExists(targetPath)) throw new NativeMessageError('backend.workingDirectoryTools.archiveTargetAlreadyExists');
          if (!(await pathExists(path.dirname(targetPath)))) throw new NativeMessageError('backend.workingDirectoryTools.archiveTargetFolderDoesNotExist');
          if (sourcePaths.some((sourcePath) => path.basename(sourcePath).toLowerCase() === '.git'))
            throw new NativeMessageError('backend.workingDirectoryTools.gitMetadataCannotArchived');
          for (const sourcePath of sourcePaths) {
            if ((await fs.promises.stat(sourcePath)).isDirectory() && isSameOrWithin(targetPath, sourcePath))
              throw new NativeMessageError('backend.workingDirectoryTools.archiveCannotCreatedInsideSelectedFolder');
          }
          if (new Set(sourcePaths.map(pathKey)).size !== sourcePaths.length)
            throw new NativeMessageError('backend.workingDirectoryTools.selectEachArchiveSourceOnlyOnce');
          assertIndependentPaths(sourcePaths);
          const basePath = commonParent(sourcePaths);
          const entries: ZipArchiveEntry[] = [];
          for (const sourcePath of sourcePaths) await collectZipEntries(sourcePath, path.relative(basePath, sourcePath).replace(/\\/g, '/'), entries);
          ensureContext();
          temporaryPath = temporarySibling(targetPath, 'archive');
          await createZipArchive(temporaryPath, entries);
          await workingDirectoryPath(repoPath, params.targetPath, nativeField('archivePath'), true);
          ensureContext();
          // Publishing must remain exclusive after the asynchronous ZIP work.
          // rename would replace a file created since the initial existence check.
          try {
            await fs.promises.link(temporaryPath, targetPath);
          } catch (publishError: unknown) {
            if ((publishError as NodeJS.ErrnoException).code === 'EEXIST') throw publishError;
            // FAT/exFAT and some network filesystems do not support hard links.
            await fs.promises.copyFile(temporaryPath, targetPath, fs.constants.COPYFILE_EXCL);
          }
          await fs.promises.unlink(temporaryPath);
          temporaryPath = null;
          return { success: true, targetPath: asPath(params.targetPath) };
        });
      } catch (error: unknown) {
        if (temporaryPath) await fs.promises.rm(temporaryPath, { force: true }).catch(() => undefined);
        return { success: false, error: nativeErrorMessage(error) };
      }
    },
  );
}
