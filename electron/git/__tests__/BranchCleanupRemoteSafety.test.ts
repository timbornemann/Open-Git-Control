import * as os from 'node:os';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GitIntegrationLifecycle } from './gitIntegrationLifecycle';
import { git, cleanupTransferFixtures } from './remoteTransferFixture';
import { cleanupFixture } from './branchCleanupFixture';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));
const lifecycles: GitIntegrationLifecycle[] = [];
const test = (name: string, work: (lifecycle: GitIntegrationLifecycle) => Promise<void>) =>
  it(
    name,
    () => {
      const lifecycle = new GitIntegrationLifecycle();
      lifecycles.push(lifecycle);
      return lifecycle.track(Promise.resolve().then(() => work(lifecycle)));
    },
    60_000,
  );
beforeEach(() => {
  vi.stubEnv('GIT_CONFIG_GLOBAL', path.join(os.tmpdir(), `ogc-cleanup-no-global-${randomUUID()}`));
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
});
afterEach(async () => {
  await Promise.all(lifecycles.splice(0).map((lifecycle) => lifecycle.close()));
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await cleanupTransferFixtures();
}, 60_000);

describe('branch cleanup remote verification', () => {
  test('unlocks only the reviewed push endpoint after its default changes', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    const upstream = f.bare('upstream');
    git(f.repo, 'remote', 'add', 'upstream', upstream);
    git(f.repo, 'branch', 'master');
    for (const [name, server] of [
      ['origin', f.server],
      ['upstream', upstream],
    ]) {
      git(f.repo, 'push', name, 'main', 'master');
      git(server, 'symbolic-ref', 'HEAD', 'refs/heads/master');
      f.state.endpointPolicies.set(server, { defaultBranch: 'master' });
    }
    let plan = await f.inspect();
    const overrides = Object.fromEntries(
      plan.targets.filter((entry) => entry.comparisonId !== 'local' && entry.name === 'main').map((entry) => [entry.comparisonId, entry.id]),
    );
    plan = await f.inspect(overrides);
    for (const entry of plan.candidates.filter((candidate) => candidate.kind === 'server' && candidate.name === 'master')) {
      expect(entry.blocks).toContainEqual({ code: 'remote-default' });
      await expect(f.execute(plan, [entry], [entry.id])).rejects.toThrow('protected');
    }
    git(f.server, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    const conflict = await f.inspect(overrides);
    let origin = conflict.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === 'master')!;
    await expect(f.execute(conflict, [origin], [origin.id])).rejects.toThrow('protected');
    f.state.endpointPolicies.set(f.server, { defaultBranch: 'main' });
    plan = await f.inspect(overrides);
    origin = plan.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === 'master')!;
    const other = plan.candidates.find((entry) => entry.remoteName === 'upstream' && entry.name === 'master')!;
    await expect(f.execute(plan, [other], [other.id])).rejects.toThrow('protected');
    await expect(f.execute(plan, [origin])).rejects.toThrow('protected');
    expect((await f.execute(plan, [origin], [origin.id])).outcomes[0].status).toBe('deleted');
    expect(f.hasRef(f.server, 'refs/heads/master')).toBe(false);
    expect(git(upstream, 'rev-parse', 'refs/heads/master')).toBe(f.initial);
    expect(git(f.repo, 'rev-parse', 'refs/heads/master')).toBe(f.initial);
  });

  test('checks the actual default again even if its commit and the comparison target did not change', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'push', 'origin', 'main:refs/heads/master');
    const plan = await f.inspect();
    const master = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'master')!;
    const pushes = vi.spyOn(lifecycle.runner, 'runResult');
    git(f.server, 'symbolic-ref', 'HEAD', 'refs/heads/master');
    f.state.defaultBranch = 'master';
    expect((await f.execute(plan, [master], [master.id])).outcomes[0]).toMatchObject({ status: 'skipped', message: 'changed' });
    expect(pushes.mock.calls.some(([, args]) => args[0] === 'push')).toBe(false);
    expect(git(f.server, 'rev-parse', 'refs/heads/master')).toBe(f.initial);
  });

  test('protects the same comparison ref when the push server has two remote names', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'remote', 'add', 'mirror', f.server);
    git(f.repo, 'push', 'origin', 'main:refs/heads/master');
    const first = await f.inspect();
    const target = first.targets.find((entry) => entry.comparisonId === 'local' && entry.name.startsWith('origin/master '))!;
    const plan = await f.inspect({ local: target.id });
    const alias = plan.candidates.find((entry) => entry.remoteName === 'mirror' && entry.name === 'master')!;
    expect(alias.blocks).toContainEqual({ code: 'protected' });
    await expect(f.execute(plan, [alias], [alias.id])).rejects.toThrow('protected');
    expect(git(f.server, 'rev-parse', alias.ref)).toBe(f.initial);
  });

  test('keeps an unknown default blocked even with an explicit comparison', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'push', 'origin', 'main:refs/heads/master');
    const first = await f.inspect();
    const target = first.targets.find((entry) => entry.comparisonId !== 'local' && entry.name === 'main')!;
    f.state.defaultBranch = '';
    git(f.server, 'symbolic-ref', 'HEAD', 'refs/heads/nonexistent');
    const plan = await f.inspect({ [target.comparisonId]: target.id });
    const candidate = plan.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === 'master')!;
    expect(candidate.blocks).toContainEqual({ code: 'unknown-default' });
    await expect(f.execute(plan, [candidate], [candidate.id])).rejects.toThrow('protected');
    expect(f.hasRef(f.server, candidate.ref)).toBe(true);
  });

  test('reports a server refusal if the default changes after the last inspection', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'push', 'origin', 'main:refs/heads/master');
    fs.writeFileSync(path.join(f.server, 'hooks', 'update'), '#!/bin/sh\ntest "$1" != "$(git symbolic-ref HEAD)"\n', { mode: 0o755 });
    const plan = await f.inspect();
    const master = plan.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === 'master')!;
    const write = f.remotes.delete.bind(f.remotes);
    vi.spyOn(f.remotes, 'delete').mockImplementation((...args) => {
      git(f.server, 'symbolic-ref', 'HEAD', 'refs/heads/master');
      return write(...args);
    });
    expect((await f.execute(plan, [master], [master.id])).outcomes[0].status).toBe('failed');
    expect(git(f.server, 'rev-parse', master.ref)).toBe(master.oid);
  });

  test('rechecks protection and open requests for each branch before sending its deletion', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    const names = ['protected-late', 'unknown-late', 'pr-late', 'independent'];
    const work = git(f.repo, 'commit-tree', 'HEAD^{tree}', '-p', f.initial, '-m', 'unmerged work');
    git(f.repo, 'push', 'origin', ...names.map((name) => work + ':refs/heads/' + name));
    const plan = await f.inspect();
    const selected = names.map((name) => plan.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === name)!);
    f.state.endpointPolicies.set(f.server, {
      branchProtection: new Map<string, boolean | null>([
        ['protected-late', true],
        ['unknown-late', null],
      ]),
      openRequests: [{ number: '42', sourceRepository: 'team/repo', sourceBranch: 'pr-late', targetRepository: 'team/repo', targetBranch: 'main' }],
    });
    const remove = vi.spyOn(f.remotes, 'delete');
    const result = await f.execute(
      plan,
      selected,
      selected.map((entry) => entry.id),
    );
    expect(result.outcomes.map((entry) => entry.status)).toEqual(['skipped', 'skipped', 'skipped', 'deleted']);
    expect(remove.mock.calls.flatMap((args) => args[2].map((branch) => branch.name))).toEqual(['independent']);
    for (const name of names.slice(0, 3)) expect(git(f.server, 'rev-parse', 'refs/heads/' + name)).toBe(work);
    expect(f.hasRef(f.server, 'refs/heads/independent')).toBe(false);
  });

  for (const timing of ['before recheck', 'at push']) {
    test(`skips a changed server-only branch ${timing} and deletes the other confirmed branch`, async (lifecycle) => {
      const f = cleanupFixture(lifecycle);
      const newTip = (parent: string, label: string) => git(f.repo, 'commit-tree', 'HEAD^{tree}', '-p', parent, '-m', label);
      const work = newTip(f.initial, 'work');
      const next = newTip(work, 'newer work');
      git(f.repo, 'push', 'origin', work + ':refs/heads/experiment', work + ':refs/heads/alt', next + ':refs/heads/object-source');
      const plan = await f.inspect();
      const chosen = ['experiment', 'alt'].map((name) => plan.candidates.find((entry) => entry.kind === 'server' && entry.name === name)!);
      const ids = chosen.map((entry) => entry.id);
      expect(chosen.every((entry) => entry.classification === 'other' && !entry.selectedByDefault)).toBe(true);
      await expect(f.execute(plan, chosen)).rejects.toThrow('protected');
      const advance = () => git(f.server, 'update-ref', 'refs/heads/experiment', next, work);
      if (timing === 'before recheck') advance();
      else {
        const original = f.remotes.delete.bind(f.remotes);
        vi.spyOn(f.remotes, 'delete').mockImplementation((...args) => {
          if (args[2].some((branch) => branch.name === 'experiment')) advance();
          return original(...args);
        });
      }
      const result = await f.execute(plan, chosen, ids);
      expect(result.outcomes).toMatchObject([
        { name: 'experiment', status: 'skipped', message: 'changed' },
        { name: 'alt', status: 'deleted' },
      ]);
      expect(git(f.server, 'rev-parse', 'refs/heads/experiment')).toBe(next);
      expect(f.hasRef(f.server, 'refs/heads/alt')).toBe(false);
      expect(git(f.repo, 'for-each-ref', '--format=%(refname)', 'refs/ogc/')).toBe('');
    });
  }
  test('retains the local counterpart when the server rejects deletion and continues independent local deletions', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'paired');
    git(f.repo, 'branch', 'independent');
    git(f.repo, 'push', 'origin', 'paired');
    git(f.server, 'config', 'receive.denyDeletes', 'true');
    const plan = await f.inspect();
    const selected = plan.candidates.filter((entry) => ['paired', 'independent'].includes(entry.name) && !entry.blocks.length);
    const result = await f.execute(plan, selected);
    expect(result.outcomes.find((outcome) => outcome.kind === 'server')?.status).toBe('failed');
    expect(result.outcomes.find((outcome) => outcome.kind === 'local' && outcome.name === 'paired')).toMatchObject({
      status: 'skipped',
      message: 'server-not-deleted',
    });
    expect(result.outcomes.find((outcome) => outcome.name === 'independent')?.status).toBe('deleted');
    expect(f.hasRef(f.repo, 'refs/heads/paired')).toBe(true);
  });

  test('rechecks the worktree after waiting for remote protection data', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'push', 'origin', 'done', 'main:refs/heads/another');
    const plan = await f.inspect();
    const selected = plan.candidates.filter((entry) => entry.kind === 'server' && entry.name !== 'main');
    const metadata = f.metadata.getMockImplementation()!;
    f.metadata.mockImplementationOnce(async (endpoint) => {
      git(f.repo, 'checkout', '--quiet', 'done');
      return metadata(endpoint);
    });
    const remove = vi.spyOn(f.remotes, 'delete');
    const result = await f.execute(plan, selected);
    expect(result.outcomes.map((entry) => entry.status)).toEqual(['skipped', 'skipped']);
    expect(remove).not.toHaveBeenCalled();
    expect(git(f.server, 'rev-parse', 'refs/heads/done')).toBe(f.initial);
  });

  test('uses an explicit SHA lease when the server advances after final inspection', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'push', 'origin', 'done');
    const next = git(f.repo, 'commit-tree', git(f.repo, 'write-tree'), '-p', f.initial, '-m', 'another users work');
    git(f.repo, 'push', 'origin', `${next}:refs/heads/object-source`);
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    const original = f.remotes.delete.bind(f.remotes);
    vi.spyOn(f.remotes, 'delete').mockImplementation(async (...args) => {
      git(f.server, 'update-ref', 'refs/heads/done', next);
      return original(...args);
    });
    const result = await f.execute(plan, [candidate]);
    expect(result.outcomes[0]).toMatchObject({ status: 'skipped', message: 'changed' });
    expect(git(f.server, 'rev-parse', 'refs/heads/done')).toBe(next);
  });

  test('analyzes and deletes only a distinct reviewed push endpoint, fetching missing objects without changing refs or tags', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    const pushServer = f.bare('separate-push');
    git(pushServer, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    git(f.repo, 'push', pushServer, 'main');
    const remoteOnly = git(
      pushServer,
      '-c',
      'user.name=Remote',
      '-c',
      'user.email=remote@example.invalid',
      'commit-tree',
      git(f.repo, 'write-tree'),
      '-p',
      f.initial,
      '-m',
      'remote only commit',
    );
    git(pushServer, 'update-ref', 'refs/heads/main', remoteOnly);
    git(pushServer, 'update-ref', 'refs/heads/done', remoteOnly);
    git(f.server, 'update-ref', 'refs/heads/done', f.initial);
    git(f.repo, 'fetch', 'origin');
    git(f.repo, 'remote', 'set-url', '--push', 'origin', pushServer);
    git(f.repo, 'tag', 'unchanged-tag');
    const refs = git(f.repo, 'for-each-ref', '--format=%(refname) %(objectname)');
    const plan = await f.inspect();
    expect(git(f.repo, 'for-each-ref', '--format=%(refname) %(objectname)')).toBe(refs);
    const candidate = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    expect(candidate).toMatchObject({ oid: remoteOnly, endpoint: pushServer, classification: 'merged', blocks: [] });
    expect((await f.execute(plan, [candidate])).outcomes[0].status).toBe('deleted');
    expect(f.hasRef(pushServer, 'refs/heads/done')).toBe(false);
    expect(f.hasRef(f.server, 'refs/heads/done')).toBe(true);
    expect(f.hasRef(f.repo, 'refs/remotes/origin/done')).toBe(true);
  });

  test('recognizes squash merges only for the exact reviewed source SHA', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'checkout', '-b', 'squashed');
    const headSha = f.commit('squash me');
    git(f.repo, 'checkout', 'main');
    git(f.repo, 'merge', '--squash', 'squashed');
    git(f.repo, 'commit', '-m', 'squash merge');
    const mergeSha = git(f.repo, 'rev-parse', 'HEAD');
    git(f.repo, 'push', 'origin', 'main', 'squashed');
    f.state.mergedRequests = [{ number: '7', sourceRepository: 'team/repo', sourceBranch: 'squashed', targetBranch: 'main', headSha, mergeSha }];
    let plan = await f.inspect();
    expect(plan.candidates.filter((entry) => entry.name === 'squashed').every((entry) => entry.classification === 'merged' && !entry.requiresForce)).toBe(true);
    expect(plan.candidates.find((entry) => entry.name === 'squashed')?.reasons[0]).toEqual({ code: 'merged-request', detail: '#7' });
    const newer = git(f.repo, 'commit-tree', git(f.repo, 'write-tree'), '-p', headSha, '-m', 'work after squash');
    git(f.repo, 'update-ref', 'refs/heads/squashed', newer);
    git(f.repo, 'push', 'origin', 'squashed');
    plan = await f.inspect();
    expect(plan.candidates.filter((entry) => entry.name === 'squashed').every((entry) => entry.classification === 'other')).toBe(true);
  });

  test('offers remote orphan candidates only after 90 days and requires the additional confirmation', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    vi.stubEnv('GIT_AUTHOR_DATE', '2020-01-01T12:00:00Z');
    vi.stubEnv('GIT_COMMITTER_DATE', '2020-01-01T12:00:00Z');
    const dormant = git(f.repo, 'commit-tree', git(f.repo, 'write-tree'), '-p', f.initial, '-m', 'dormant work');
    vi.stubEnv('GIT_AUTHOR_DATE', undefined);
    vi.stubEnv('GIT_COMMITTER_DATE', undefined);
    git(f.repo, 'push', 'origin', `${dormant}:refs/heads/dormant`);
    f.state.now = Date.parse('2020-03-30T12:00:00Z');
    let plan = await f.inspect();
    expect(plan.candidates.find((entry) => entry.name === 'dormant')?.classification).toBe('other');
    f.state.now = Date.parse('2020-03-31T12:00:00Z');
    plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'dormant')!;
    expect(candidate).toMatchObject({ classification: 'orphaned', requiresForce: true, selectedByDefault: false, blocks: [] });
    await expect(f.execute(plan, [candidate])).rejects.toThrow('additional confirmation');
    expect((await f.execute(plan, [candidate], [candidate.id])).outcomes[0].status).toBe('deleted');
  });

  test('does not retry a deletion with an unknown network outcome and retains its local counterpart', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'paired');
    git(f.repo, 'push', 'origin', 'paired');
    const plan = await f.inspect();
    const selected = plan.candidates.filter((entry) => entry.name === 'paired');
    const original = lifecycle.runner.run.bind(lifecycle.runner);
    vi.spyOn(lifecycle.runner, 'run').mockImplementation((repo, args, options) => {
      if (args[0] === 'ls-remote' && args.includes('--refs')) return Promise.reject(new Error('Connection lost while verifying deletion.'));
      return original(repo, args, options);
    });
    const pushes = vi.spyOn(lifecycle.runner, 'runResult');
    const result = await f.execute(plan, selected);
    expect(result.outcomes.find((entry) => entry.kind === 'server')?.status).toBe('unknown');
    expect(result.outcomes.find((entry) => entry.kind === 'local')).toMatchObject({ status: 'skipped', message: 'server-not-deleted' });
    expect(pushes.mock.calls.filter(([, args]) => args[0] === 'push')).toHaveLength(1);
    expect(f.hasRef(f.server, 'refs/heads/paired')).toBe(false);
    expect(f.hasRef(f.repo, 'refs/heads/paired')).toBe(true);
  });

  for (const change of ['recreated after acceptance', 'removed after rejection'] as const)
    test(`verifies a remote ref ${change} without repeating the push`, async (lifecycle) => {
      const f = cleanupFixture(lifecycle);
      const ref = 'refs/heads/master';
      const next = git(f.repo, 'commit-tree', 'HEAD^{tree}', '-p', f.initial, '-m', 'concurrent work');
      git(f.repo, 'push', 'origin', 'main:' + ref, next + ':refs/heads/another');
      const plan = await f.inspect();
      const candidate = plan.candidates.find((entry) => entry.remoteName === 'origin' && entry.name === 'master')!;
      const runResult = lifecycle.runner.runResult.bind(lifecycle.runner);
      const commands = vi.spyOn(lifecycle.runner, 'runResult').mockImplementation(async (repo, args, options) => {
        if (args[0] !== 'push') return runResult(repo, args, options);
        if (change === 'removed after rejection') git(f.server, 'update-ref', ref, next, f.initial);
        const result = await runResult(repo, args, options);
        if (change === 'removed after rejection') git(f.server, 'update-ref', '-d', ref, next);
        else git(f.server, 'update-ref', ref, next, '0'.repeat(next.length));
        return result;
      });
      const result = await f.execute(plan, [candidate], [candidate.id]);
      expect(commands.mock.calls.filter(([, args]) => args[0] === 'push')).toHaveLength(1);
      if (change === 'removed after rejection') {
        expect(result.outcomes[0]).toMatchObject({ status: 'skipped', message: 'changed' });
        expect(f.hasRef(f.server, ref)).toBe(false);
      } else {
        expect(result.outcomes[0]).toMatchObject({ status: 'unknown', message: 'changed' });
        expect(git(f.server, 'rev-parse', ref)).toBe(next);
      }
    });

  test('classifies an orphan by its fetch upstream independently of a separate push server', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'checkout', '-b', 'orphaned');
    f.commit('unmerged orphan');
    git(f.repo, 'push', '-u', 'origin', 'orphaned');
    git(f.repo, 'checkout', 'main');
    const pushServer = f.bare('push-copy');
    git(pushServer, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    git(f.repo, 'push', pushServer, 'main', 'orphaned');
    git(f.server, 'update-ref', '-d', 'refs/heads/orphaned');
    git(f.repo, 'remote', 'set-url', '--push', 'origin', pushServer);
    const plan = await f.inspect();
    expect(plan.candidates.find((candidate) => candidate.kind === 'local' && candidate.name === 'orphaned')).toMatchObject({
      classification: 'orphaned',
      requiresForce: true,
      blocks: [],
    });
    expect(f.hasRef(pushServer, 'refs/heads/orphaned')).toBe(true);
  });

  test('preserves tracking refs if their remote configuration changes while deletion is running', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'push', 'origin', 'done');
    const other = f.bare('new-fetch-target');
    git(other, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    git(f.repo, 'push', other, 'main', 'done');
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    const original = f.remotes.delete.bind(f.remotes);
    vi.spyOn(f.remotes, 'delete').mockImplementation(async (...args) => {
      const result = await original(...args);
      git(f.repo, 'remote', 'set-url', 'origin', other);
      return result;
    });
    expect((await f.execute(plan, [candidate])).outcomes[0].status).toBe('deleted');
    expect(f.hasRef(f.repo, 'refs/remotes/origin/done')).toBe(true);
    expect(f.hasRef(other, 'refs/heads/done')).toBe(true);
  });
});
