// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGitCommandWorkflow } from '../useGitCommandWorkflow';
import { gitClient } from '@/services/gitClient';
import * as electronApi from '@/services/electronApi';
import * as branchChanges from '@/components/branch-change/branchChangeDialogState';

const args = (mode = 'default') => ['mergeIntoBranch', 'feature', 'main', mode, 'a'.repeat(40), 'b'.repeat(40)];
let root: Root, current: ReturnType<typeof useGitCommandWorkflow>;
let input: Parameters<typeof useGitCommandWorkflow>[0];
function Harness() {
  current = useGitCommandWorkflow(input);
  return null;
}
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.createElement('div'));
  input = {
    workspace: { activeRepo: '/repo', addOpenRepo: vi.fn(), setActiveTab: vi.fn() },
    settings: { language: 'en', confirmDangerousOps: true, defaultBranch: 'main', secretScanBeforePushEnabled: false },
    onUpdateSettings: vi.fn(),
    triggerRefresh: vi.fn(),
    setConfirmDialog: vi.fn(),
    setGitActionToast: vi.fn(),
    setConflictResolverPath: vi.fn(),
  };
  vi.spyOn(gitClient, 'isAvailable').mockReturnValue(true);
  vi.spyOn(gitClient, 'ensureCommitIdentity').mockResolvedValue(true);
  vi.spyOn(gitClient, 'runGitCommandForRepo').mockResolvedValue({ success: true, data: '' });
});
afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});
async function render() {
  await act(async () => root.render(createElement(Harness)));
}
async function run(mode = 'default') {
  let result = false;
  await act(async () => {
    result = await current.runGitCommand(args(mode), 'Merged into main', 'Merging into main…', { expectedRepoPath: '/repo' });
  });
  return result;
}

describe('cross-branch merge workflow', () => {
  it('uses guided branch switching even when general dangerous-operation warnings are disabled', async () => {
    input.settings.confirmDangerousOps = false;
    vi.spyOn(electronApi, 'getElectronApi').mockReturnValue({ git: { inspectBranchChange: vi.fn() } } as never);
    const guided = vi.spyOn(branchChanges, 'requestBranchChange').mockResolvedValue({ switched: true, restored: false, conflicts: [] });
    await render();
    let switched = false;
    await act(async () => {
      switched = await current.runGitCommand(['checkout', 'feature'], 'Switched');
    });
    expect(switched).toBe(true);
    expect(guided).toHaveBeenCalledWith('/repo', { kind: 'existing', branch: 'feature' }, expect.any(AbortSignal));
    expect(gitClient.runGitCommandForRepo).not.toHaveBeenCalled();
    expect(input.triggerRefresh).toHaveBeenCalled();
    expect(current.isGitActionRunningRef.current).toBe(false);
  });

  it.each(['default', 'noFf'])('checks commit identity for %s before dispatching and refreshes the resulting branch', async (mode) => {
    await render();
    expect(await run(mode)).toBe(true);
    expect(gitClient.ensureCommitIdentity).toHaveBeenCalledWith('/repo');
    expect(gitClient.runGitCommandForRepo).toHaveBeenCalledExactlyOnceWith('/repo', 'mergeIntoBranch', ...args(mode).slice(1));
    expect(input.triggerRefresh).toHaveBeenCalled();
    expect(input.setGitActionToast).toHaveBeenCalledWith({ msg: 'Merged into main', isError: false });
    expect(current.isGitActionRunning).toBe(false);
  });

  it.each(['squash', 'ffOnly'])('does not ask for a commit identity for the non-committing %s mode', async (mode) => {
    await render();
    expect(await run(mode)).toBe(true);
    expect(gitClient.ensureCommitIdentity).not.toHaveBeenCalled();
  });

  it('does not switch when identity setup is cancelled or the repository changes while it is open', async () => {
    await render();
    vi.mocked(gitClient.ensureCommitIdentity).mockResolvedValue(false);
    expect(await run()).toBe(false);
    expect(gitClient.runGitCommandForRepo).not.toHaveBeenCalled();
    let accept!: (ready: boolean) => void;
    vi.mocked(gitClient.ensureCommitIdentity).mockReturnValue(
      new Promise((resolve) => {
        accept = resolve;
      }),
    );
    let pending!: Promise<boolean>;
    await act(async () => {
      pending = current.runGitCommand(args(), 'Merged');
    });
    input = { ...input, workspace: { ...input.workspace, activeRepo: '/other' } };
    await render();
    await act(async () => {
      accept(true);
      await pending;
    });
    expect(gitClient.runGitCommandForRepo).not.toHaveBeenCalled();
  });

  it('opens the existing conflict resolver and releases the run lock after a conflicting merge', async () => {
    await render();
    vi.mocked(gitClient.runGitCommandForRepo).mockImplementation(async (_repo, command) =>
      command === 'statusPorcelain'
        ? { success: true, data: 'UU shared.txt\n' }
        : { success: false, error: 'Merge into "main" did not finish. This target branch remains active.' },
    );
    expect(await run()).toBe(false);
    expect(input.setConflictResolverPath).not.toHaveBeenCalled();
    expect(input.workspace.setActiveTab).toHaveBeenCalledWith('repo', expect.any(Function));
    act(() => vi.mocked(input.workspace.setActiveTab).mock.calls[0][1]?.());
    expect(input.setConflictResolverPath).toHaveBeenCalledWith('shared.txt');
    expect(current.isGitActionRunningRef.current).toBe(false);
  });

  it('does not open push setup when a merge error mentions an upstream branch', async () => {
    await render();
    const error = "fatal: unable to create '/repo/no upstream branch/.git/index.lock': File exists";
    vi.mocked(gitClient.runGitCommandForRepo).mockImplementation(async (_repo, command) =>
      command === 'statusPorcelain' ? { success: true, data: '' } : { success: false, error },
    );
    expect(await run()).toBe(false);
    expect(input.setGitActionToast).toHaveBeenCalledWith({ msg: error, isError: true });
  });

  it('uses the structured diagnostic for recovery and forwards it to the error notification', async () => {
    await render();
    const error = 'Command failed: git merge main\nGit output: CONFLICT (content): Merge conflict in misleading.txt';
    const gitError = { kind: 'locked', exitCode: 128, output: 'fatal: index.lock exists' } as const;
    vi.mocked(gitClient.runGitCommandForRepo).mockImplementation(async (_repo, command) =>
      command === 'statusPorcelain' ? { success: true, data: '' } : { success: false, error, gitError },
    );
    expect(await run()).toBe(false);
    expect(input.setConflictResolverPath).not.toHaveBeenCalled();
    expect(input.setGitActionToast).toHaveBeenCalledWith({ msg: error, isError: true, gitError });
  });
});
