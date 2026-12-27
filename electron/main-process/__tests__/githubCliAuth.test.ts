import { beforeEach, expect, it, vi } from 'vitest';
import { runGithubCliOneClickLogin } from '../githubCliAuth';

const runGh = vi.hoisted(() => vi.fn<(file: string, args: string[]) => Promise<{ stdout: string; stderr: string }>>());
vi.mock('child_process', () => ({
  execFile: Object.assign(vi.fn(), { [Symbol.for('nodejs.util.promisify.custom')]: runGh }),
}));
vi.mock('../../system-tools/toolRuntime', () => ({ toolExecutable: () => 'gh-fixture', toolEnvironment: () => ({}) }));
vi.mock('../nativeMessage', () => ({ nativeMessage: (key: string) => key }));

const host = 'github.example.test';
const tokenArgs = ['auth', 'token', '--hostname', host];

beforeEach(() => {
  runGh.mockReset().mockResolvedValueOnce({ stdout: 'gh version 2', stderr: '' });
});

it('requests workflow access when starting a new GitHub CLI login', async () => {
  runGh
    .mockRejectedValueOnce(new Error('not signed in'))
    .mockResolvedValueOnce({ stdout: '', stderr: '' })
    .mockResolvedValueOnce({ stdout: 'new-token\n', stderr: '' });

  await expect(runGithubCliOneClickLogin(host)).resolves.toEqual({ accessToken: 'new-token' });
  expect(runGh.mock.calls.map(([, args]) => args)).toEqual([
    ['--version'],
    tokenArgs,
    ['auth', 'login', '--hostname', host, '--web', '--git-protocol', 'https', '--scopes', 'repo,read:user,workflow'],
    tokenArgs,
  ]);
});

it('reuses an existing CLI token without starting a login or refreshing permissions', async () => {
  runGh.mockResolvedValueOnce({ stdout: 'existing-token\n', stderr: '' });

  await expect(runGithubCliOneClickLogin(host)).resolves.toEqual({ accessToken: 'existing-token' });
  expect(runGh.mock.calls.map(([, args]) => args)).toEqual([['--version'], tokenArgs]);
});
