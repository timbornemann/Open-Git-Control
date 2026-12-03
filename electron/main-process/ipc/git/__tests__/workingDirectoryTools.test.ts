import { nativeErrorMessage } from '../../../nativeMessage';
import { fieldArgument, type NativeField } from '../../../../nativeField';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IpcChannel } from '../../../../../src/types/ipcContract';
import { registerWorkingDirectoryToolsHandlers } from '../workingDirectoryTools';
import * as zipArchive from '../../../zipArchive';

const { assertEntryAccessMock, createEntrySafelyMock, handleMock } = vi.hoisted(() => ({
  assertEntryAccessMock: vi.fn(),
  createEntrySafelyMock: vi.fn(),
  handleMock: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: { handle: handleMock },
}));
vi.mock('../workingDirectoryFileCreation', () => ({
  assertWindowsWorkingDirectoryAccess: assertEntryAccessMock,
  createWorkingDirectoryEntrySafely: createEntrySafelyMock,
}));
vi.mock('../../../zipArchive', async (importOriginal) => {
  const original = await importOriginal<typeof zipArchive>();
  return { ...original, createZipArchive: vi.fn(original.createZipArchive) };
});

describe('working-directory tool handlers', () => {
  const handlers = new Map<string, (...args: any[]) => Promise<any>>();
  let repoPath = '';

  beforeEach(() => {
    repoPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-working-tools-'));
    handlers.clear();
    handleMock.mockReset();
    assertEntryAccessMock.mockReset();
    createEntrySafelyMock.mockReset();
    createEntrySafelyMock.mockImplementation((targetPath: string) => fs.mkdirSync(targetPath));
    handleMock.mockImplementation((channel: string, handler: (...args: any[]) => Promise<any>) => handlers.set(channel, handler));
    const workingDirectoryPath = (_repoPath: string, value: unknown, field: NativeField, allowMissing = false) => {
      const label = nativeErrorMessage(fieldArgument(field), 'en');
      const relativePath = String(value ?? '');
      if (!relativePath) throw new Error(`${label} is required.`);
      const resolvedPath = path.resolve(repoPath, relativePath);
      const relative = path.relative(repoPath, resolvedPath);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error(`${label} escapes the repository.`);
      if (!allowMissing && !fs.existsSync(resolvedPath)) throw new Error(`${label} does not exist.`);
      return resolvedPath;
    };
    registerWorkingDirectoryToolsHandlers({
      gitService: { getRepoPath: () => repoPath } as any,
      workingDirectoryPath,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(repoPath, { recursive: true, force: true });
  });

  it('renames overlapping targets through temporary paths', async () => {
    fs.writeFileSync(path.join(repoPath, 'first.txt'), 'first');
    fs.writeFileSync(path.join(repoPath, 'second.txt'), 'second');

    const result = await handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
      {},
      {
        moves: [
          { sourcePath: 'first.txt', targetPath: 'second.txt' },
          { sourcePath: 'second.txt', targetPath: 'first.txt' },
        ],
        createParentFolders: false,
      },
      repoPath,
    );

    expect(result).toEqual({ success: true });
    expect(fs.readFileSync(path.join(repoPath, 'first.txt'), 'utf8')).toBe('second');
    expect(fs.readFileSync(path.join(repoPath, 'second.txt'), 'utf8')).toBe('first');
  });

  it('creates requested type folders before moving files', async () => {
    fs.writeFileSync(path.join(repoPath, 'photo.jpeg'), 'photo');

    await expect(
      handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
        {},
        { moves: [{ sourcePath: 'photo.jpeg', targetPath: 'images/photo.jpeg' }], createParentFolders: true },
        repoPath,
      ),
    ).resolves.toEqual({ success: true });

    expect(createEntrySafelyMock).toHaveBeenCalledWith(path.join(repoPath, 'images'), 'folder');
    expect(fs.readFileSync(path.join(repoPath, 'images', 'photo.jpeg'), 'utf8')).toBe('photo');
  });

  it('rejects target collisions before changing any selected file', async () => {
    fs.writeFileSync(path.join(repoPath, 'photo.jpeg'), 'jpeg');
    fs.writeFileSync(path.join(repoPath, 'photo.jpg'), 'jpg');

    await expect(
      handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
        {},
        { moves: [{ sourcePath: 'photo.jpeg', targetPath: 'photo.jpg' }], createParentFolders: false },
        repoPath,
      ),
    ).resolves.toEqual({ success: false, error: 'Target already exists: photo.jpg' });

    expect(fs.readFileSync(path.join(repoPath, 'photo.jpeg'), 'utf8')).toBe('jpeg');
    expect(fs.readFileSync(path.join(repoPath, 'photo.jpg'), 'utf8')).toBe('jpg');
  });

  it('rejects a folder selected together with one of its descendants before moving anything', async () => {
    fs.mkdirSync(path.join(repoPath, 'source'));
    fs.mkdirSync(path.join(repoPath, 'target'));
    fs.writeFileSync(path.join(repoPath, 'source', 'child.txt'), 'child');

    await expect(
      handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
        {},
        {
          moves: [
            { sourcePath: 'source', targetPath: 'target/source' },
            { sourcePath: 'source/child.txt', targetPath: 'target/child.txt' },
          ],
          createParentFolders: false,
        },
        repoPath,
      ),
    ).resolves.toEqual({ success: false, error: 'Select either a folder or entries inside it, not both.' });

    expect(fs.readFileSync(path.join(repoPath, 'source', 'child.txt'), 'utf8')).toBe('child');
    expect(fs.existsSync(path.join(repoPath, 'target', 'source'))).toBe(false);
    expect(fs.existsSync(path.join(repoPath, 'target', 'child.txt'))).toBe(false);
  });

  it('rejects an inaccessible source before staging any move', async () => {
    fs.writeFileSync(path.join(repoPath, 'source.txt'), 'source');
    assertEntryAccessMock.mockImplementation((targetPath: string) => {
      if (targetPath === path.join(repoPath, 'source.txt')) throw new Error('Source access denied.');
    });

    await expect(
      handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
        {},
        { moves: [{ sourcePath: 'source.txt', targetPath: 'target.txt' }], createParentFolders: false },
        repoPath,
      ),
    ).resolves.toEqual({ success: false, error: 'Source access denied.' });

    expect(fs.readFileSync(path.join(repoPath, 'source.txt'), 'utf8')).toBe('source');
    expect(fs.existsSync(path.join(repoPath, 'target.txt'))).toBe(false);
  });

  it('rejects a destination within a folder that is moved in the same batch', async () => {
    fs.mkdirSync(path.join(repoPath, 'source', 'nested'), { recursive: true });
    fs.writeFileSync(path.join(repoPath, 'file.txt'), 'preserved');
    const result = await handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
      {},
      {
        moves: [
          { sourcePath: 'source', targetPath: 'renamed' },
          { sourcePath: 'file.txt', targetPath: 'source/nested/file.txt' },
        ],
      },
      repoPath,
    );
    expect(result).toEqual({ success: false, error: 'A target folder cannot be moved as part of the same operation.' });
    expect(fs.readFileSync(path.join(repoPath, 'file.txt'), 'utf8')).toBe('preserved');
    expect(fs.existsSync(path.join(repoPath, 'renamed'))).toBe(false);
  });

  it('rolls back a move if the published target loses usable access', async () => {
    fs.writeFileSync(path.join(repoPath, 'source.txt'), 'source');
    assertEntryAccessMock.mockImplementation((targetPath: string) => {
      if (targetPath === path.join(repoPath, 'target.txt')) throw new Error('Target access denied.');
    });

    await expect(
      handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.(
        {},
        { moves: [{ sourcePath: 'source.txt', targetPath: 'target.txt' }], createParentFolders: false },
        repoPath,
      ),
    ).resolves.toEqual({ success: false, error: 'Target access denied.' });

    expect(fs.readFileSync(path.join(repoPath, 'source.txt'), 'utf8')).toBe('source');
    expect(fs.existsSync(path.join(repoPath, 'target.txt'))).toBe(false);
  });

  describe.each([
    { layout: 'chain', targets: ['b', 'c', 'd'] },
    { layout: 'swap', targets: ['b', 'a'] },
  ])('rollback of a $layout', ({ targets }) => {
    const sources = ['a', 'b', 'c'].slice(0, targets.length);
    const failures = ['staging', 'publication', 'published access'].flatMap((phase) => sources.map((source, index) => ({ phase, source, index })));
    it.each(failures)('restores names and contents after $phase fails for $source', async ({ phase, index }) => {
      const moves = sources.map((sourcePath, i) => ({ sourcePath, targetPath: targets[i] }));
      const originalFiles = [...sources, 'unrelated'];
      for (const name of originalFiles) fs.writeFileSync(path.join(repoPath, name), 'content of ' + name);

      const rename = fs.promises.rename;
      let renames = 0;
      const failAt = (phase === 'staging' ? 0 : sources.length) + index + 1;
      vi.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => {
        renames++;
        if (phase !== 'published access' && renames === failAt) throw new Error('Simulated rename failure');
        await rename(from, to);
      });
      assertEntryAccessMock.mockImplementation(() => {
        if (phase === 'published access' && renames === failAt) throw new Error('Simulated access failure');
      });

      const result = await handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.({}, { moves }, repoPath);
      expect(result).toEqual({ success: false, error: phase === 'published access' ? 'Simulated access failure' : 'Simulated rename failure' });
      expect(fs.readdirSync(repoPath).sort()).toEqual(originalFiles);
      for (const name of originalFiles) expect(fs.readFileSync(path.join(repoPath, name), 'utf8')).toBe('content of ' + name);
    });
  });

  it('restores a folder with its contents and removes the parent created for its destination', async () => {
    fs.mkdirSync(path.join(repoPath, 'b'));
    fs.writeFileSync(path.join(repoPath, 'b', 'child'), 'folder content');
    fs.writeFileSync(path.join(repoPath, 'a'), 'file content');
    const moves = [
      { sourcePath: 'a', targetPath: 'b' },
      { sourcePath: 'b', targetPath: 'created/folder' },
    ];
    assertEntryAccessMock.mockImplementation((target: string) => {
      if (target === path.join(repoPath, 'created', 'folder')) throw new Error('Simulated access failure');
    });

    await expect(handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.({}, { moves, createParentFolders: true }, repoPath)).resolves.toEqual({
      success: false,
      error: 'Simulated access failure',
    });
    expect(fs.readdirSync(repoPath).sort()).toEqual(['a', 'b']);
    expect(fs.readFileSync(path.join(repoPath, 'a'), 'utf8')).toBe('file content');
    expect(fs.readdirSync(path.join(repoPath, 'b'))).toEqual(['child']);
    expect(fs.readFileSync(path.join(repoPath, 'b', 'child'), 'utf8')).toBe('folder content');
  });

  it('preserves new occupants, reports unresolved locations, and restores independent moves', async () => {
    const moves = ['a', 'b', 'c'].map((sourcePath) => ({ sourcePath, targetPath: sourcePath + '-moved' }));
    for (const { sourcePath } of moves) fs.writeFileSync(path.join(repoPath, sourcePath), 'original ' + sourcePath);
    assertEntryAccessMock.mockImplementation((target: string) => {
      if (target !== path.join(repoPath, 'c-moved')) return;
      fs.writeFileSync(path.join(repoPath, 'a'), 'new occupant at original path');
      fs.renameSync(path.join(repoPath, 'b-moved'), path.join(repoPath, 'externally-relocated'));
      fs.writeFileSync(path.join(repoPath, 'b-moved'), 'replacement at published path');
      throw new Error('Simulated access failure');
    });

    const result = await handlers.get(IpcChannel.GitApplyWorkingDirectoryMoves)?.({}, { moves }, repoPath);
    const savedA = fs.readdirSync(repoPath).find((name) => name.startsWith('.a.ogc-move-'));
    expect(savedA).toBeDefined();
    expect(result.success).toBe(false);
    expect(result.error).toContain('Simulated access failure');
    expect(result.error).toContain(path.join(repoPath, savedA!));
    expect(result.error).toContain(path.join(repoPath, 'b-moved'));
    expect(fs.readdirSync(repoPath).sort()).toEqual([savedA, 'a', 'b-moved', 'c', 'externally-relocated']);
    expect(fs.readFileSync(path.join(repoPath, savedA!), 'utf8')).toBe('original a');
    expect(fs.readFileSync(path.join(repoPath, 'a'), 'utf8')).toBe('new occupant at original path');
    expect(fs.readFileSync(path.join(repoPath, 'b-moved'), 'utf8')).toBe('replacement at published path');
    expect(fs.readFileSync(path.join(repoPath, 'externally-relocated'), 'utf8')).toBe('original b');
    expect(fs.readFileSync(path.join(repoPath, 'c'), 'utf8')).toBe('original c');
  });

  it('lists repository folders without exposing Git metadata', async () => {
    fs.mkdirSync(path.join(repoPath, 'zeta'));
    fs.mkdirSync(path.join(repoPath, 'alpha', 'nested'), { recursive: true });
    fs.mkdirSync(path.join(repoPath, '.git', 'objects'), { recursive: true });

    await expect(handlers.get(IpcChannel.GitListWorkingDirectoryFolders)?.({}, repoPath, '')).resolves.toEqual({
      success: true,
      data: ['alpha', 'zeta'],
    });
    await expect(handlers.get(IpcChannel.GitListWorkingDirectoryFolders)?.({}, repoPath, 'alpha')).resolves.toEqual({
      success: true,
      data: ['alpha/nested'],
    });
  });

  it.each(process.platform === 'win32' ? ['original', 'lowercase'] : ['original'])(
    'omits destination folders that do not have usable Windows access (%s path casing)',
    async (pathCasing) => {
      if (pathCasing === 'lowercase') repoPath = repoPath.toLowerCase();
      fs.mkdirSync(path.join(repoPath, 'accessible'));
      fs.mkdirSync(path.join(repoPath, 'blocked'));
      // Match the native realpath used by the handler, including Windows short-name expansion and casing.
      const blockedPath = await fs.promises.realpath(path.join(repoPath, 'blocked'));
      assertEntryAccessMock.mockImplementation(async (targetPath: string) => {
        if (path.resolve(targetPath) === blockedPath) throw new Error('Access denied.');
      });

      await expect(handlers.get(IpcChannel.GitListWorkingDirectoryFolders)?.({}, repoPath, '')).resolves.toEqual({
        success: true,
        data: ['accessible'],
      });
      expect(assertEntryAccessMock).toHaveBeenCalledWith(blockedPath);
    },
  );

  it('finds top-level empty trees and deletes only folders that are still empty', async () => {
    fs.mkdirSync(path.join(repoPath, 'empty', 'nested'), { recursive: true });
    fs.mkdirSync(path.join(repoPath, 'kept'));
    fs.writeFileSync(path.join(repoPath, 'kept', 'content.txt'), 'content');

    await expect(handlers.get(IpcChannel.GitFindEmptyWorkingDirectoryFolders)?.({}, [], repoPath)).resolves.toEqual({
      success: true,
      data: ['empty'],
    });
    await expect(handlers.get(IpcChannel.GitDeleteEmptyWorkingDirectoryFolders)?.({}, ['empty'], repoPath)).resolves.toEqual({ success: true });
    expect(fs.existsSync(path.join(repoPath, 'empty'))).toBe(false);

    await expect(handlers.get(IpcChannel.GitDeleteEmptyWorkingDirectoryFolders)?.({}, ['kept'], repoPath)).resolves.toEqual({
      success: false,
      error: 'Folder is no longer empty: kept',
    });
    expect(fs.readFileSync(path.join(repoPath, 'kept', 'content.txt'), 'utf8')).toBe('content');
  });

  it('creates a standard stored ZIP archive containing selected files and folders', async () => {
    fs.writeFileSync(path.join(repoPath, 'alpha.txt'), 'alpha');
    fs.mkdirSync(path.join(repoPath, 'folder'));
    fs.writeFileSync(path.join(repoPath, 'folder', 'beta.txt'), 'beta');

    await expect(
      handlers.get(IpcChannel.GitCreateWorkingDirectoryArchive)?.({}, { sourcePaths: ['alpha.txt', 'folder'], targetPath: 'bundle.zip' }, repoPath),
    ).resolves.toEqual({ success: true, targetPath: 'bundle.zip' });

    const archive = fs.readFileSync(path.join(repoPath, 'bundle.zip'));
    expect(archive.readUInt32LE(0)).toBe(0x04034b50);
    expect(archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))).toBeGreaterThan(0);
    expect(archive.includes(Buffer.from('alpha.txt'))).toBe(true);
    expect(archive.includes(Buffer.from('folder/'))).toBe(true);
    expect(archive.includes(Buffer.from('folder/beta.txt'))).toBe(true);
    expect(archive.includes(Buffer.from('alpha'))).toBe(true);
    expect(archive.includes(Buffer.from('beta'))).toBe(true);
  });

  it('preserves a destination created while the ZIP archive is being written', async () => {
    fs.writeFileSync(path.join(repoPath, 'source.txt'), 'source');
    const original = await vi.importActual<typeof zipArchive>('../../../zipArchive');
    vi.mocked(zipArchive.createZipArchive).mockImplementationOnce(async (temporaryPath, entries) => {
      await original.createZipArchive(temporaryPath, entries);
      fs.writeFileSync(path.join(repoPath, 'bundle.zip'), 'new file from another operation');
    });

    const result = await handlers.get(IpcChannel.GitCreateWorkingDirectoryArchive)?.({}, { sourcePaths: ['source.txt'], targetPath: 'bundle.zip' }, repoPath);
    expect(result).toMatchObject({ success: false });
    expect(fs.readFileSync(path.join(repoPath, 'bundle.zip'), 'utf8')).toBe('new file from another operation');
    expect(fs.readdirSync(repoPath).sort()).toEqual(['bundle.zip', 'source.txt']);
  });

  it('continues handling event-loop work during a recursive empty-folder scan', async () => {
    for (let index = 0; index < 128; index++) fs.mkdirSync(path.join(repoPath, `folder-${index}`, 'nested'), { recursive: true });
    let ticked = false;
    const timer = setTimeout(() => {
      ticked = true;
    }, 0);
    try {
      const result = await handlers.get(IpcChannel.GitFindEmptyWorkingDirectoryFolders)?.({}, [], repoPath);
      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(128);
      expect(ticked).toBe(true);
    } finally {
      clearTimeout(timer);
    }
  });
});
