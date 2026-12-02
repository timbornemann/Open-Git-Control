import { CommitEditBlockedError } from '../../../git/commitMessageEditInspection';
import { rememberNativeLanguage } from '../../settingsFile';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IpcChannel } from '../../../../src/types/ipcContract';
import type { GitService } from '../../../GitService';
import { GitRunner } from '../../../git/GitRunner';
import { RepoJobRegistry } from '../../repoJobRegistry';
import { registerCommitMessageEditHandlers } from '../git/registerCommitMessageEditHandlers';

const { handle } = vi.hoisted(() => ({ handle: vi.fn() }));
vi.mock('electron', () => ({ ipcMain: { handle } }));
describe('commit edit IPC authorization and lifecycle', () => {
  const handlers = new Map<string, (...args: any[]) => any>();
  beforeEach(() => {
    handlers.clear();
    handle.mockImplementation((channel, handler) => handlers.set(channel, handler));
  });
  function setup() {
    let repo = 'C:/repo';
    let busy = false;
    const registry = new RepoJobRegistry();
    const service = registerCommitMessageEditHandlers({
      gitService: { runner: new GitRunner(), getRepoPath: () => repo } as GitService,
      repoJobRegistry: registry,
      ensureCommitProtectionIsIdle: () => {
        if (busy) throw new Error('busy');
      },
      beginCommitProtection: () => {
        if (busy) return null;
        busy = true;
        return () => {
          busy = false;
        };
      },
    });
    const event = { sender: { id: 1, send: vi.fn() } };
    const request = {
      repoPath: repo,
      commitHash: 'a'.repeat(40),
      expectedHead: 'b'.repeat(40),
      expectedBranch: 'refs/heads/main',
      title: 'Edited',
      description: '',
      operationId: randomUUID(),
    };
    const switchRepo = () => {
      repo = 'C:/different';
      registry.cancelForRepoChange(repo);
    };
    return { service, event, request, switchRepo, isBusy: () => busy };
  }
  it('rejects non-active paths before running Git', async () => {
    const { service, event, request } = setup();
    const inspect = vi.spyOn(service, 'inspect');
    const reword = vi.spyOn(service, 'reword');
    expect(await handlers.get(IpcChannel.GitInspectCommitMessageEdit)!(event, { ...request, repoPath: 'C:/other' })).toMatchObject({ success: false });
    expect(await handlers.get(IpcChannel.GitRewordCommitMessage)!(event, { ...request, repoPath: 'C:/other' })).toMatchObject({ success: false });
    expect(inspect).not.toHaveBeenCalled();
    expect(reword).not.toHaveBeenCalled();
  });
  it.each(['cancel', 'switch'])('handles %s, rejects duplicate/concurrent jobs and releases protection', async (kind) => {
    const { service, event, request, switchRepo, isBusy } = setup();
    vi.spyOn(service, 'reword').mockImplementation(async (_input, context) => {
      context.progress('remotes');
      await new Promise<void>((_resolve, reject) => {
        context.signal.addEventListener('abort', () => reject(new Error('aborted')));
      });
      throw new Error('unreachable');
    });
    const running = handlers.get(IpcChannel.GitRewordCommitMessage)!(event, request);
    expect(isBusy()).toBe(true);
    expect(await handlers.get(IpcChannel.GitRewordCommitMessage)!(event, request)).toMatchObject({ success: false });
    expect(await handlers.get(IpcChannel.GitRewordCommitMessage)!(event, { ...request, operationId: randomUUID() })).toMatchObject({ success: false });
    expect(handlers.get(IpcChannel.GitCancelCommitMessageEdit)!({ sender: { id: 2 } }, request.operationId)).toBe(false);
    if (kind === 'switch') switchRepo();
    else expect(handlers.get(IpcChannel.GitCancelCommitMessageEdit)!(event, request.operationId)).toBe(true);
    expect(await running).toMatchObject({ success: false, cancelled: true });
    expect(isBusy()).toBe(false);
    expect(event.sender.send.mock.calls.map((call) => call[1].status)).toEqual(['start', 'progress', 'cancelled']);
  });
  it('reports the stable block reason and full detail independently of the message language', async () => {
    const { service, event, request } = setup();
    const detail = 'path: with: colons';
    vi.spyOn(service, 'reword').mockRejectedValueOnce(new CommitEditBlockedError('worktree', detail));
    try {
      rememberNativeLanguage('de');
      expect(await handlers.get(IpcChannel.GitRewordCommitMessage)!(event, request)).toEqual({
        success: false,
        error: 'Bearbeiten der Commit-Nachricht gesperrt (in anderem Arbeitsbaum verwendet): path: with: colons',
        block: { reason: 'worktree', detail },
      });
    } finally {
      rememberNativeLanguage('en');
    }
  });
  it('keeps an unrequested abort failure distinct from cancellation', async () => {
    const { service, event, request } = setup();
    vi.spyOn(service, 'reword').mockRejectedValueOnce(Object.assign(new Error('Git operation was aborted.'), { name: 'AbortError' }));
    expect(await handlers.get(IpcChannel.GitRewordCommitMessage)!(event, request)).toEqual({ success: false, error: 'Git operation was aborted.' });
    expect(event.sender.send.mock.calls.at(-1)?.[1].status).toBe('failed');
  });
});
