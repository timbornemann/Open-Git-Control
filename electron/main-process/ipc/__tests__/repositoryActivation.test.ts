import { afterEach, describe, expect, it, vi } from 'vitest';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { GitService } from '../../../GitService';
import * as autoCommitJournal from '../../../ai/AutoCommitJournal';
import { CommitMessageEditService } from '../../../git/CommitMessageEditService';
import { registerGitHandlers } from '../registerGitHandlers';

const { handlers, clearApprovals } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: any[]) => Promise<any>>(),
  clearApprovals: vi.fn(),
}));
vi.mock('electron', () => ({ ipcMain: { handle: (channel: string, handler: (...args: any[]) => Promise<any>) => handlers.set(channel, handler) } }));
vi.mock('../git/secretScanCommitGuard', () => ({ registerSecretScanCommitGuard: () => ({ clearApprovals }) }));

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function register() {
  const gitService = new GitService();
  vi.spyOn(gitService, 'resolveRepositoryPathAsync').mockImplementation(async (path) => path);
  vi.spyOn(gitService.runner, 'detectIsBareRepository').mockResolvedValue(false);
  const editRecovery = vi.spyOn(CommitMessageEditService.prototype, 'recover').mockResolvedValue(undefined);
  const aiRecovery = vi.spyOn(autoCommitJournal, 'recoverAutoCommitAtPath').mockResolvedValue(false);
  const commitStats = { onUpdate: vi.fn(), interruptBackgroundWork: vi.fn(), setActiveRepo: vi.fn() };
  const workingTree = { setActiveRepo: vi.fn() };
  const jobs = { cancelForRepoChange: vi.fn() };
  const guard = registerGitHandlers({
    gitService,
    secretScanService: {} as any,
    commitStatsService: commitStats as any,
    workingTreeService: workingTree as any,
    readSettingsWithMigration: vi.fn(),
    repoJobRegistry: jobs as any,
  });
  const abortScan = vi.spyOn(guard, 'abortActiveScan');
  const activateScan = vi.spyOn(guard, 'setActiveRepository');
  const event = { sender: { send: vi.fn() } };
  const select = (repo: string) => handlers.get(IpcChannel.GitSetRepo)!(event, repo);
  const clear = () => handlers.get(IpcChannel.GitClearRepo)!(event);
  return { gitService, editRecovery, aiRecovery, commitStats, workingTree, jobs, abortScan, activateScan, event, select, clear };
}

afterEach(() => {
  vi.restoreAllMocks();
  handlers.clear();
  clearApprovals.mockClear();
});

describe('repository activation during journal recovery', () => {
  it.each([
    { recovery: 'commit message edit', next: 'repo-b' },
    { recovery: 'AI commit', next: null },
    { recovery: 'AI commit', next: 'repo-a' },
  ])('keeps the newer selection ($next) when $recovery finishes late', async ({ recovery, next }) => {
    const app = register();
    const entered = deferred();
    const resume = deferred();
    const pause = async () => {
      entered.resolve();
      await resume.promise;
    };
    if (recovery === 'commit message edit') app.editRecovery.mockImplementationOnce(pause);
    else
      app.aiRecovery.mockImplementationOnce(async () => {
        await pause();
        return true;
      });

    const older = app.select('repo-a');
    await entered.promise;
    if (next === null) await expect(app.clear()).resolves.toBe(true);
    else await expect(app.select(next)).resolves.toBe(next);
    resume.resolve();
    await expect(older).rejects.toThrow('Repository selection changed.');

    expect(app.gitService.getRepoPath()).toBe(next);
    expect(app.jobs.cancelForRepoChange.mock.calls).toEqual([['repo-a'], [next]]);
    expect(app.workingTree.setActiveRepo).toHaveBeenCalledTimes(2);
    expect(app.commitStats.setActiveRepo.mock.calls).toEqual([[next ?? '']]);
    expect(app.activateScan.mock.calls).toEqual(next ? [[next]] : []);
    expect(app.abortScan).toHaveBeenCalledOnce();
    expect(clearApprovals).toHaveBeenCalledOnce();
    expect(app.event.sender.send).not.toHaveBeenCalled();
    if (recovery === 'commit message edit') expect(app.aiRecovery.mock.calls.map(([, repo]) => repo)).toEqual([next]);
  });

  it.each(['done', 'failed'])('reports %s AI journal recovery for the current selection', async (status) => {
    const app = register();
    if (status === 'failed') app.aiRecovery.mockRejectedValueOnce(new Error('recovery failed'));
    else app.aiRecovery.mockResolvedValueOnce(true);
    await expect(app.select('repo-a')).resolves.toBe('repo-a');
    expect(app.event.sender.send).toHaveBeenCalledWith(
      IpcChannel.JobEvent,
      expect.objectContaining({ operation: IpcChannel.GitAiAutoCommit, status, details: { repoPath: 'repo-a', phase: status } }),
    );
    expect(app.commitStats.setActiveRepo.mock.calls).toEqual([['repo-a']]);
  });
});
