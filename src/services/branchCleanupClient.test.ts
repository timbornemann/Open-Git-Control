// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ElectronAPI } from '@/shared/ipc/contracts/electronApi';
import { branchCleanupClient, getLocalBranchWorktree } from './branchCleanupClient';
import { BRANCH_WORKTREE_FORMAT } from '@/shared/git/localBranchRefs';
import { createBranchCleanupApi } from '../../electron/preload/createBranchCleanupApi';
import { IpcChannel } from '@/types/ipcContract';

afterEach(() => {
  delete window.electronAPI;
  vi.restoreAllMocks();
});
describe('branch cleanup typed IPC boundary', () => {
  it('reads the exact local checkout afresh and preserves the complete worktree path', async () => {
    const ref = 'refs/heads/topic';
    const path = '/repos/linked tree\nsecond line ';
    const read = vi
      .fn()
      .mockResolvedValueOnce({ success: true, data: [ref, ' ', path, '\n'].join('\0') })
      .mockResolvedValueOnce({ success: true, data: [ref, '*', '/repo', '\n'].join('\0') })
      .mockResolvedValueOnce({ success: true, data: [ref, ' ', '', '\n'].join('\0') })
      .mockResolvedValueOnce({ success: true, data: [ref + '/child', ' ', path, '\n'].join('\0') })
      .mockResolvedValueOnce({ success: false, error: 'unavailable' });
    window.electronAPI = { git: { runGitCommandForRepo: read } } as unknown as ElectronAPI;
    await expect(getLocalBranchWorktree('/repo', 'topic')).resolves.toEqual({ path, current: false });
    await expect(getLocalBranchWorktree('/repo', 'topic')).resolves.toEqual({ path: '/repo', current: true });
    for (let i = 0; i < 3; i++) await expect(getLocalBranchWorktree('/repo', 'topic')).resolves.toBeNull();
    expect(read).toHaveBeenCalledTimes(5);
    expect(read).toHaveBeenCalledWith('/repo', 'forEachRef', BRANCH_WORKTREE_FORMAT, ref);
  });

  it('forwards all five client methods and preload channels without caching inspections', async () => {
    const invoke = vi.fn().mockResolvedValue({ success: true });
    const api = createBranchCleanupApi({ invoke });
    window.electronAPI = { git: api } as unknown as ElectronAPI;
    const inspect = { repoPath: 'C:/repo', operationId: 'inspection' };
    const execute = {
      repoPath: 'C:/repo',
      operationId: 'execution',
      planId: 'plan',
      selectedIds: ['branch'],
      confirmation: { kind: 'local' as const, candidateIds: ['branch'] },
    };
    await branchCleanupClient.inspectBranchCleanup(inspect);
    await branchCleanupClient.inspectBranchCleanup(inspect);
    await branchCleanupClient.executeBranchCleanup(execute);
    await branchCleanupClient.cancelBranchCleanup('execution');
    await branchCleanupClient.getBranchCleanupPreferences('C:/repo');
    await branchCleanupClient.saveBranchCleanupPreferences('C:/repo', { protectedPatterns: ['release/*'] });
    expect(invoke.mock.calls).toEqual([
      [IpcChannel.GitInspectBranchCleanup, inspect],
      [IpcChannel.GitInspectBranchCleanup, inspect],
      [IpcChannel.GitExecuteBranchCleanup, execute],
      [IpcChannel.GitCancelBranchCleanup, 'execution'],
      [IpcChannel.GitBranchCleanupPreferencesGet, 'C:/repo'],
      [IpcChannel.GitBranchCleanupPreferencesSave, 'C:/repo', { protectedPatterns: ['release/*'] }],
    ]);
  });
});
