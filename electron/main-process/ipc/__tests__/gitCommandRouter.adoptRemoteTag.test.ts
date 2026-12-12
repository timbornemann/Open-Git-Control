import * as os from 'node:os';
import { afterEach, expect, it, vi } from 'vitest';
import type { GitService } from '../../../GitService';
import { gitExitError } from '../../../git/GitProcessFailure';
import { GitIntegrationLifecycle } from '../../../git/__tests__/gitIntegrationLifecycle';
import { cleanupTransferFixtures, fixture, git } from '../../../git/__tests__/remoteTransferFixture';
import { handleGitCommand } from '../gitCommandRouter';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));
afterEach(cleanupTransferFixtures);

it('reports a blocked local tag and succeeds after the conflicting ref is removed', async () => {
  const lifecycle = new GitIntegrationLifecycle();
  try {
    const { repo, initial } = fixture(lifecycle);
    git(repo, 'update-ref', 'refs/ogc/remote-tags/origin/release', initial);
    git(repo, 'tag', 'release/older');
    const service = { runCommandAtPath: lifecycle.runner.run.bind(lifecycle.runner) } as GitService;
    const adopt = () => handleGitCommand({ sender: {} }, service, 'adoptRemoteTag', ['origin', 'release'], repo);
    expect(await adopt()).toMatchObject({ success: false, gitError: { exitCode: 128 } });
    expect(git(repo, 'rev-parse', 'refs/tags/release/older')).toBe(initial);
    git(repo, 'tag', '-d', 'release/older');
    expect(await adopt()).toEqual({ success: true, data: '' });
    expect(git(repo, 'rev-parse', 'refs/tags/release')).toBe(initial);
  } finally {
    await lifecycle.close();
  }
}, 30000);

it('recognizes a concurrent local tag even when the update failure is localized', async () => {
  const runCommandAtPath = vi
    .fn()
    .mockRejectedValueOnce(gitExitError('', 1, 'Tag fehlt'))
    .mockResolvedValueOnce('a'.repeat(40))
    .mockRejectedValueOnce(gitExitError('Referenz existiert bereits', 128, ''))
    .mockResolvedValueOnce('b'.repeat(40));
  const service = { runCommandAtPath } as unknown as GitService;
  expect(await handleGitCommand({ sender: {} }, service, 'adoptRemoteTag', ['origin', 'release'], '/repo')).toEqual({ success: true, data: '' });
  expect(runCommandAtPath).toHaveBeenLastCalledWith('/repo', ['rev-parse', '--verify', '--quiet', 'refs/tags/release']);
});

it('stops before writing if the initial tag lookup fails unexpectedly', async () => {
  const runCommandAtPath = vi.fn().mockRejectedValueOnce(gitExitError('cannot read refs', 128, ''));
  const service = { runCommandAtPath } as unknown as GitService;
  expect(await handleGitCommand({ sender: {} }, service, 'adoptRemoteTag', ['origin', 'release'], '/repo')).toMatchObject({
    success: false,
    error: 'cannot read refs',
  });
  expect(runCommandAtPath).toHaveBeenCalledTimes(1);
});
