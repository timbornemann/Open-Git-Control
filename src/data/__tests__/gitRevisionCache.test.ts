import { afterEach, describe, expect, it, vi } from 'vitest';
import { gitClient } from '@/services/gitClient';
import { setActiveResourceRepository } from '../clientCache';

const repo = '/project';
const otherRepo = '/other';
const messageArgs = ['--format=%B', '-s'];

afterEach(() => vi.unstubAllGlobals());

describe('Git revision reads through the IPC cache', () => {
  it.each([40, 64])('refreshes the Amend subject after checkout and reuses the same %i-character object ID', async (length) => {
    const oid = 'a'.repeat(length);
    let subject = 'Initial';
    const runGitCommand = vi.fn(async () => {
      subject = 'Actual second head';
      return { success: true, data: '' };
    });
    const runGitCommandForRepo = vi.fn(async (path: string, _command: string, ...args: string[]) => ({
      success: true,
      data: path === otherRepo ? 'Other repository' : args.at(-1) === oid ? 'Initial' : subject,
    }));
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommand, runGitCommandForRepo } } });
    setActiveResourceRepository(repo);
    const readMessage = (path: string, revision: string) => gitClient.runGitCommandForRepo(path, 'show', ...messageArgs, revision);

    expect(await readMessage(repo, 'HEAD')).toMatchObject({ data: 'Initial' });
    expect(await readMessage(repo, oid)).toMatchObject({ data: 'Initial' });
    expect(await readMessage(otherRepo, 'HEAD')).toMatchObject({ data: 'Other repository' });
    await gitClient.runGitCommand(...gitClient.buildCheckoutBranchArgs('second'));

    expect(await readMessage(repo, 'HEAD')).toMatchObject({ data: 'Actual second head' });
    expect(await readMessage(repo, oid)).toMatchObject({ data: 'Initial' });
    expect(await readMessage(otherRepo, 'HEAD')).toMatchObject({ data: 'Other repository' });
    expect(runGitCommandForRepo.mock.calls).toEqual([
      [repo, 'show', ...messageArgs, 'HEAD'],
      [repo, 'show', ...messageArgs, oid],
      [otherRepo, 'show', ...messageArgs, 'HEAD'],
      [repo, 'show', ...messageArgs, 'HEAD'],
    ]);
  });

  it('refreshes ref decorations on the same full commit ID after checkout', async () => {
    const oid = 'a'.repeat(40);
    const runGitCommandForRepo = vi
      .fn()
      .mockResolvedValueOnce({ success: true, data: 'HEAD -> main' })
      .mockResolvedValueOnce({ success: true, data: '' })
      .mockResolvedValueOnce({ success: true, data: 'main' });
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommandForRepo } } });

    const readDecorations = () => gitClient.runGitCommandForRepo(repo, 'show', '-s', '--format=%D', oid);
    expect(await readDecorations()).toMatchObject({ data: 'HEAD -> main' });
    await gitClient.runGitCommandForRepo(repo, 'checkout', 'second');
    expect(await readDecorations()).toMatchObject({ data: 'main' });
  });

  it('resolves a remote branch and an abbreviated object ID again after fetch', async () => {
    const ambiguous = { success: false, error: 'short object ID decaf123 is ambiguous' };
    const runGitCommandForRepo = vi
      .fn()
      .mockResolvedValueOnce({ success: true, data: 'First remote commit' })
      .mockResolvedValueOnce({ success: true, data: 'Unique match' })
      .mockResolvedValueOnce({ success: true, data: '' })
      .mockResolvedValueOnce({ success: true, data: 'Second remote commit' })
      .mockResolvedValueOnce(ambiguous);
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommandForRepo } } });

    const readMessage = (revision: string) => gitClient.runGitCommandForRepo(repo, 'show', ...messageArgs, revision);
    expect(await readMessage('origin/main')).toMatchObject({ data: 'First remote commit' });
    expect(await readMessage('decaf123')).toMatchObject({ data: 'Unique match' });
    await gitClient.runGitCommandForRepo(repo, 'fetch', 'origin');
    expect(await readMessage('origin/main')).toMatchObject({ data: 'Second remote commit' });
    expect(await readMessage('decaf123')).toEqual(ambiguous);
  });

  it.each([
    ['explicit HEAD', ['--format=', 'HEAD', '--', 'f'.repeat(40)]],
    ['implicit HEAD', ['--format=', '--', 'f'.repeat(64)]],
  ] as const)('still refreshes %s when a path looks like a complete object ID', async (_label, args) => {
    const runGitCommandForRepo = vi
      .fn()
      .mockResolvedValueOnce({ success: true, data: 'old patch' })
      .mockResolvedValueOnce({ success: true, data: '' })
      .mockResolvedValueOnce({ success: true, data: 'new patch' });
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommandForRepo } } });

    const readPatch = () => gitClient.runGitCommandForRepo(repo, 'show', ...args);
    expect(await readPatch()).toMatchObject({ data: 'old patch' });
    await gitClient.runGitCommandForRepo(repo, 'checkout', 'second');
    expect(await readPatch()).toMatchObject({ data: 'new patch' });
  });

  it('keeps the cached HEAD message when only the index changes', async () => {
    const runGitCommandForRepo = vi.fn().mockResolvedValue({ success: true, data: 'Initial' });
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommandForRepo } } });

    await gitClient.runGitCommandForRepo(repo, 'show', ...messageArgs, 'HEAD');
    await gitClient.runGitCommandForRepo(repo, 'add', '--', 'file.txt');
    await gitClient.runGitCommandForRepo(repo, 'show', ...messageArgs, 'HEAD');
    expect(runGitCommandForRepo.mock.calls).toEqual([
      [repo, 'show', ...messageArgs, 'HEAD'],
      [repo, 'add', '--', 'file.txt'],
    ]);
  });

  it('does not repopulate HEAD with an IPC response started before the checkout', async () => {
    let finishOldRead!: (value: { success: true; data: string }) => void;
    const oldResponse = new Promise((resolve) => {
      finishOldRead = resolve;
    });
    const runGitCommandForRepo = vi
      .fn()
      .mockReturnValueOnce(oldResponse)
      .mockResolvedValueOnce({ success: true, data: '' })
      .mockResolvedValueOnce({ success: true, data: 'Actual second head' });
    vi.stubGlobal('window', { electronAPI: { git: { runGitCommandForRepo } } });
    const readHead = () => gitClient.runGitCommandForRepo(repo, 'show', ...messageArgs, 'HEAD');

    const oldRead = Promise.allSettled([readHead()]);
    await vi.waitFor(() => expect(runGitCommandForRepo).toHaveBeenCalledOnce());
    await gitClient.runGitCommandForRepo(repo, 'checkout', 'second');
    finishOldRead({ success: true, data: 'Initial' });
    await oldRead;
    expect(await readHead()).toMatchObject({ data: 'Actual second head' });
    expect(runGitCommandForRepo).toHaveBeenCalledTimes(3);
  });
});
