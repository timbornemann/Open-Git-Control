import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { readCleanupHistory } from '../branchCleanupHistory';
import { GitIntegrationLifecycle } from './gitIntegrationLifecycle';
import { cleanupTransferFixtures, fixture, git } from './remoteTransferFixture';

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

const targetAt = (oid: string) => ({ id: 'target', comparisonId: 'origin', name: 'main', branch: 'main', oid });
const context = () => ({
  ownerId: 1,
  generation: 1,
  signal: lifecycle.signal,
  ensureActive: () => lifecycle.signal.throwIfAborted(),
  progress: vi.fn(),
});

it('counts 100 merged and 100 unmerged tips, merge proofs and overlapping merge parents in bounded Git batches', async () => {
  const { repo, initial } = fixture(lifecycle);
  const input = Array.from(
    { length: 200 },
    (_, i) => `commit refs/heads/main\ncommitter Test <test@example.invalid> ${1700000000 + i} +0000\ndata 2\nci\n${i ? '' : 'from ' + initial + '\n'}\n`,
  ).join('');
  execFileSync('git', ['fast-import', '--quiet'], { cwd: repo, input, windowsHide: true });
  const oids = git(repo, 'rev-list', '--reverse', `${initial}..main`).split(/\r?\n/);
  expect(oids).toHaveLength(200);
  const target = targetAt(oids[99]);
  const side = git(repo, 'commit-tree', 'HEAD^{tree}', '-p', oids[150], '-m', 'side');
  const merge = git(repo, 'commit-tree', 'HEAD^{tree}', '-p', oids[199], '-p', side, '-m', 'merge');
  const missing = 'a'.repeat(initial.length);
  const tree = git(repo, 'rev-parse', 'HEAD^{tree}');
  const tips = [...oids, merge, missing, tree].map((oid) => ({ oid, target, requests: [{ mergeSha: side }, { mergeSha: missing }] }));
  const run = vi.spyOn(lifecycle.runner, 'run');
  const history = await readCleanupHistory(lifecycle.runner, repo, tips, false, context());
  expect(run.mock.calls).toHaveLength(4);
  expect(run.mock.calls.every(([, args]) => args.join(' ').length < 10_000)).toBe(true);
  for (const [i, oid] of oids.entries()) {
    expect(history.count(oid, target)).toBe(Math.max(0, i - 99));
    expect(history.dates.get(oid)).toBe((1700000000 + i) * 1000);
  }
  expect(history.count(merge, target)).toBe(Number(git(repo, 'rev-list', '--count', merge, '--not', target.oid)));
  expect(history.count(side, target)).toBe(52);
  expect(history.count(missing, target)).toBeNull();
  expect(history.count(tree, target)).toBeNull();
}, 30_000);

it('does not infer a merge from a missing target, an incomplete repository or a failed graph walk', async () => {
  const oid = 'a'.repeat(40);
  const target = targetAt('b'.repeat(40));
  const tips = [{ oid, target, requests: [] }];
  const run = vi.fn(async (_repo: string, args: string[]) => {
    if (args.includes('--timestamp')) return `1700000000 ${oid}\n1700000001 ${target.oid}\n`;
    throw new Error('inaccessible history');
  });
  const analyze = (incomplete: boolean) => readCleanupHistory({ run }, '/repo', tips, incomplete, context());
  run.mockResolvedValueOnce(`1700000000 ${oid}\n`);
  expect((await analyze(false)).count(oid, target)).toBeNull();
  expect((await analyze(true)).count(oid, target)).toBeNull();
  expect(run).toHaveBeenCalledTimes(2);
  expect((await analyze(false)).count(oid, target)).toBeNull();
  expect(run.mock.lastCall?.[1]).toContain('--count');
});

it('uses the exact individual count for a truncated graph instead of accepting an absent tip', async () => {
  const oid = 'a'.repeat(40);
  const target = targetAt('b'.repeat(40));
  const run = vi.fn(async (_repo: string, args: string[]) => {
    if (args.includes('--timestamp')) return `1700000000 ${oid}\n1700000001 ${target.oid}\n`;
    if (args.includes('--count')) return '25000';
    const limit = Number(args.find((arg) => arg.startsWith('--max-count='))?.split('=')[1]);
    return Array.from({ length: limit }, (_, i) => i.toString(16).padStart(40, '0')).join('\n');
  });
  const history = await readCleanupHistory({ run }, '/repo', [{ oid, target, requests: [] }], false, context());
  expect(history.count(oid, target)).toBe(25000);
});

it('does not start individual queries after the graph walk is cancelled', async () => {
  const oid = 'a'.repeat(40);
  const target = targetAt('b'.repeat(40));
  const controller = new AbortController();
  const active = { ...context(), signal: controller.signal, ensureActive: () => controller.signal.throwIfAborted() };
  const run = vi.fn(async (_repo: string, args: string[]) => {
    if (args.includes('--timestamp')) return `1700000000 ${oid}\n1700000001 ${target.oid}\n`;
    controller.abort(new Error('cancelled'));
    throw new Error('stopped');
  });
  await expect(readCleanupHistory({ run }, '/repo', [{ oid, target, requests: [] }], false, active)).rejects.toThrow('cancelled');
  expect(run).toHaveBeenCalledTimes(2);
});
