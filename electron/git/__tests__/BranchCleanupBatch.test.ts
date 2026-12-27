import * as os from 'node:os';
import * as path from 'node:path';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitIntegrationLifecycle } from './gitIntegrationLifecycle';
import { git, cleanupTransferFixtures } from './remoteTransferFixture';
import { cleanupFixture } from './branchCleanupFixture';
import { serverCleanupBatches } from '../BranchCleanupRemotes';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));
let lifecycle: GitIntegrationLifecycle;
beforeEach(() => {
  vi.stubEnv('GIT_CONFIG_GLOBAL', path.join(os.tmpdir(), `ogc-cleanup-no-global-${randomUUID()}`));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  lifecycle = new GitIntegrationLifecycle();
});
afterEach(async () => {
  await lifecycle.close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await cleanupTransferFixtures();
}, 60_000);

it(
  'inspects and deletes 100 distinct merged remote tips',
  () =>
    lifecycle.track(
      (async () => {
        const f = cleanupFixture(lifecycle);
        const numbers = Array.from({ length: 100 }, (_, i) => i + 1);
        const timestamp = Number(git(f.repo, 'show', '-s', '--format=%ct', 'HEAD'));
        const input = numbers
          .map(
            (n) =>
              `commit refs/heads/main\ncommitter Test <test@example.invalid> ${timestamp + n} +0000\ndata 2\nci\n${n === 1 ? 'from ' + f.initial + '\n' : ''}\n`,
          )
          .join('');
        execFileSync('git', ['fast-import', '--quiet'], { cwd: f.repo, input, windowsHide: true });
        git(f.repo, 'push', '--quiet', 'origin', 'main', ...numbers.map((n) => `main~${n}:refs/heads/topic/${n}`));
        const runs = vi.spyOn(lifecycle.runner, 'run');
        const results = vi.spyOn(lifecycle.runner, 'runResult');
        const plan = await f.inspect();
        const branches = plan.candidates.filter((c) => c.kind === 'server' && c.name.startsWith('topic/'));
        expect(branches).toHaveLength(100);
        expect(branches.find((c) => c.classification !== 'merged' || c.blocks.length !== 0)).toBeUndefined();
        expect(runs.mock.calls.filter(([, args]) => args[0] === 'rev-list').length).toBeLessThanOrEqual(2);
        expect(git(f.repo, 'for-each-ref', '--format=%(refname)', 'refs/remotes/origin/topic').split('\n')).toHaveLength(100);
        runs.mockClear();
        results.mockClear();
        f.metadata.mockClear();
        const { outcomes } = await f.execute(plan, branches);
        expect(f.metadata).toHaveBeenCalledOnce();
        expect(f.metadata).toHaveBeenCalledWith(expect.anything(), expect.anything(), false);
        expect(runs.mock.calls.filter(([, args]) => args[0] === 'ls-remote')).toHaveLength(2);
        const pushes = results.mock.calls.filter(([, args]) => args[0] === 'push');
        expect(pushes).toHaveLength(1);
        const args = pushes[0][1];
        expect(args.filter((arg) => arg.startsWith('--force-with-lease='))).toEqual(branches.map((branch) => `--force-with-lease=${branch.ref}:${branch.oid}`));
        expect(args.slice(args.indexOf('--') + 2)).toEqual(branches.map((branch) => `:${branch.ref}`));
        expect(outcomes.map((o) => o.status)).toEqual(numbers.map(() => 'deleted'));
        expect(git(f.server, 'for-each-ref', '--format=%(refname)', 'refs/heads')).toBe('refs/heads/main');
        expect(git(f.repo, 'for-each-ref', '--format=%(refname)', 'refs/remotes/origin/topic')).toBe('');
      })(),
    ),
  60_000,
);

it(
  'keeps endpoints separate and limits both ref count and argument size',
  () =>
    lifecycle.track(
      (async () => {
        const f = cleanupFixture(lifecycle);
        const plan = await f.inspect();
        const base = plan.candidates.find((c) => c.kind === 'server')!;
        const short = Array.from({ length: 101 }, (_, i) => ({ ...base, name: `topic/${i}` }));
        const long = short.slice(0, 80).map((branch) => ({ ...branch, name: '長'.repeat(65) + branch.name, comparisonId: 'second' }));
        const groups = serverCleanupBatches([...short.slice(0, 1), ...long, ...short.slice(1)]);
        expect(groups.flat().filter((c) => c.comparisonId === 'second')).toEqual(long);
        expect(groups.flat().filter((c) => c.comparisonId === base.comparisonId)).toEqual(short);
        expect(groups.filter((group) => group[0].comparisonId === base.comparisonId).map((group) => group.length)).toEqual([100, 1]);
        expect(groups.filter((group) => group[0].comparisonId === 'second').length).toBeGreaterThan(1);
        for (const group of groups) expect(new Set(group.map((c) => c.comparisonId)).size).toBe(1);
      })(),
    ),
  60_000,
);

it(
  'verifies a push that completed during cancellation but never starts the next batch',
  () =>
    lifecycle.track(
      (async () => {
        const f = cleanupFixture(lifecycle);
        const numbers = Array.from({ length: 101 }, (_, i) => i + 1);
        git(f.repo, 'push', '--quiet', 'origin', ...numbers.map((n) => `main:refs/heads/topic/${n}`));
        const plan = await f.inspect();
        const branches = plan.candidates.filter((c) => c.kind === 'server' && c.name.startsWith('topic/'));
        const stop = new AbortController();
        const run = lifecycle.runner.runResult.bind(lifecycle.runner);
        const calls = vi.spyOn(lifecycle.runner, 'runResult').mockImplementation(async (repo, args, options) => {
          const result = await run(repo, args, options);
          if (args[0] === 'push') stop.abort();
          return result;
        });
        const signal = AbortSignal.any([lifecycle.signal, stop.signal]);
        const result = await f.execute(plan, branches, [], { ...f.context, signal, ensureActive: () => signal.throwIfAborted() });
        expect(result.cancelled).toBe(true);
        expect(calls.mock.calls.filter(([, args]) => args[0] === 'push')).toHaveLength(1);
        expect(result.outcomes.filter((o) => o.status === 'deleted')).toHaveLength(100);
        expect(result.outcomes[100]).toMatchObject({ name: branches[100].name, status: 'skipped', message: 'cancelled' });
        expect(git(f.server, 'for-each-ref', '--format=%(refname)', 'refs/heads/topic')).toBe(branches[100].ref);
      })(),
    ),
  60_000,
);
