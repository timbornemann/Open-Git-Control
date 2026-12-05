import * as fs from 'node:fs';
import * as os from 'node:os';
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

describe('branch cleanup snapshot and deletion safeguards', () => {
  test('locks aliased common and per-worktree Git directories only once', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'done');
    const physicalGitDir = fs.realpathSync.native(path.join(f.repo, '.git'));
    const commonAlias = path.join(f.root, 'common-alias');
    fs.symlinkSync(physicalGitDir, commonAlias, process.platform === 'win32' ? 'junction' : 'dir');
    const run = lifecycle.runner.run.bind(lifecycle.runner);
    vi.spyOn(lifecycle.runner, 'run').mockImplementation((repo, args, options) => {
      // Git can mix logical/physical paths, e.g. /var vs /private/var or Windows 8.3 names.
      if (args[0] === 'rev-parse' && args[1] === '--git-common-dir') return Promise.resolve(commonAlias);
      if (args[0] === 'rev-parse' && args[1] === '--absolute-git-dir') return Promise.resolve(physicalGitDir);
      return run(repo, args, options);
    });
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
    expect((await f.execute(plan, [candidate])).outcomes[0]).toMatchObject({ status: 'deleted', message: 'deleted' });
    expect(f.hasRef(f.repo, candidate.ref)).toBe(false);
    expect(fs.existsSync(path.join(physicalGitDir, 'HEAD.lock'))).toBe(false);
  });

  test('preserves foreign worktree HEAD locks and releases only locks acquired by cleanup', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'branch', 'occupied');
    const worktree = path.join(f.root, 'occupied-worktree');
    git(f.repo, 'worktree', 'add', worktree, 'occupied');
    const foreignLock = path.join(git(worktree, 'rev-parse', '--absolute-git-dir'), 'HEAD.lock');
    fs.writeFileSync(foreignLock, 'owned by another Git operation\n');
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
    expect((await f.execute(plan, [candidate])).outcomes[0].status).toBe('failed');
    expect(f.hasRef(f.repo, candidate.ref)).toBe(true);
    expect(fs.readFileSync(foreignLock, 'utf8')).toBe('owned by another Git operation\n');
    expect(fs.existsSync(path.join(f.repo, '.git', 'HEAD.lock'))).toBe(false);
  });

  test('binds plans to their window, generation and lifetime and rejects protected selections', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'done');
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
    await expect(f.execute(plan, [candidate], [], { ...f.context, ownerId: 2 })).rejects.toThrow('expired');
    await expect(f.execute(plan, [candidate], [], { ...f.context, generation: 1 })).rejects.toThrow('expired');
    await expect(f.execute(plan, [plan.candidates.find((entry) => entry.name === 'main')!])).rejects.toThrow('protected');
    f.state.now += 15 * 60_000;
    await expect(f.execute(plan, [candidate])).rejects.toThrow('expired');
    expect(f.hasRef(f.repo, 'refs/heads/done')).toBe(true);
  });

  test('skips a branch advanced after the preview', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'branch', 'alt');
    const plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
    const alt = plan.candidates.find((entry) => entry.name === 'alt')!;
    const next = git(f.repo, 'commit-tree', git(f.repo, 'write-tree'), '-p', f.initial, '-m', 'new work');
    git(f.repo, 'update-ref', candidate.ref, next);
    expect((await f.execute(plan, [candidate, alt], [candidate.id, alt.id])).outcomes).toMatchObject([
      { status: 'skipped', message: 'changed' },
      { status: 'deleted' },
    ]);
    expect(git(f.repo, 'rev-parse', candidate.ref)).toBe(next);
    expect(f.hasRef(f.repo, alt.ref)).toBe(false);
  });

  for (const former of ['main', 'master']) {
    test(`deletes a confirmed local ${former} and unmerged work without touching either server ref`, async (lifecycle) => {
      const f = cleanupFixture(lifecycle, false);
      git(f.repo, 'branch', '-m', 'trunk');
      git(f.server, 'symbolic-ref', 'HEAD', 'refs/heads/trunk');
      f.state.defaultBranch = 'trunk';
      f.state.protected.clear();
      git(f.repo, 'remote', 'add', 'origin', f.server);
      git(f.repo, 'branch', former);
      git(f.repo, 'checkout', '-b', 'experiment');
      const work = f.commit('unmerged experiment');
      git(f.repo, 'checkout', 'trunk');
      git(f.repo, 'push', 'origin', 'trunk', former, 'experiment');
      const plan = await f.inspect();
      const chosen = plan.candidates.filter((entry) => entry.kind === 'local' && [former, 'experiment'].includes(entry.name));
      expect(chosen).toHaveLength(2);
      const ids = chosen.map((candidate) => candidate.id);
      expect(chosen.every((candidate) => !candidate.selectedByDefault)).toBe(true);
      await expect(f.execute(plan, chosen)).rejects.toThrow();
      const remote = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === former)!;
      const request = {
        repoPath: f.repo,
        operationId: randomUUID(),
        planId: plan.id,
        selectedIds: ids,
        confirmation: { kind: 'local' as const, candidateIds: ids },
      };
      for (const invalid of [
        { ...request, confirmation: { kind: 'local' as const, candidateIds: [ids[0], 'unknown'] } },
        { ...request, selectedIds: [ids[0], ids[0]] },
        { ...request, selectedIds: [ids[0], remote.id], confirmation: { kind: 'local' as const, candidateIds: [ids[0], remote.id] } },
      ])
        await expect(f.cleanup.execute(invalid, f.context)).rejects.toThrow();
      expect((await f.execute(plan, chosen, ids)).outcomes.map((entry) => entry.status)).toEqual(['deleted', 'deleted']);
      expect(git(f.repo, 'for-each-ref', '--format=%(refname)', 'refs/heads/')).toBe('refs/heads/trunk');
      expect(git(f.repo, 'symbolic-ref', '--short', 'HEAD')).toBe('trunk');
      expect(git(f.repo, 'for-each-ref', '--format=%(refname)', 'refs/ogc/')).toBe('');
      expect(git(f.server, 'rev-parse', 'refs/heads/' + former)).toBe(f.initial);
      expect(git(f.server, 'rev-parse', 'refs/heads/experiment')).toBe(work);
      await expect(f.execute(plan, chosen, ids)).rejects.toThrow('expired');
    });
  }

  test('cannot grant an exception to a matching user pattern, an active comparison or a linked worktree', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'master');
    git(f.repo, 'branch', 'occupied');
    git(f.repo, 'worktree', 'add', path.join(f.root, 'active-work'), 'occupied');
    f.preferences.write(f.repo, { protectedPatterns: ['m*'] });
    const first = await f.inspect();
    const target = first.targets.find((entry) => entry.name === 'main')!;
    const plan = await f.inspect({ local: target.id });
    for (const name of ['main', 'master', 'occupied']) {
      const candidate = plan.candidates.find((entry) => entry.name === name)!;
      await expect(f.execute(plan, [candidate], [candidate.id])).rejects.toThrow('protected');
      expect(f.hasRef(f.repo, candidate.ref)).toBe(true);
    }
  });

  for (const change of ['advanced', 'removed'] as const)
    test(`skips a branch ${change} immediately before the ref transaction`, async (lifecycle) => {
      const f = cleanupFixture(lifecycle, false);
      git(f.repo, 'branch', 'done');
      git(f.repo, 'branch', 'alt');
      const plan = await f.inspect();
      const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
      const alt = plan.candidates.find((entry) => entry.name === 'alt')!;
      const next = git(f.repo, 'commit-tree', git(f.repo, 'write-tree'), '-p', f.initial, '-m', 'concurrent work');
      const original = lifecycle.runner.withExclusiveWrite.bind(lifecycle.runner);
      let raced = false;
      vi.spyOn(lifecycle.runner, 'withExclusiveWrite').mockImplementation((repo, command, work, signal) =>
        original(
          repo,
          command,
          async (scoped) =>
            work({
              ...scoped,
              input: async (cwd, args, input, ignoreAbort, environment) => {
                if (!raced && command === 'branch-cleanup' && args.includes('update-ref')) {
                  raced = true;
                  if (change === 'advanced') git(f.repo, 'update-ref', candidate.ref, next);
                  else git(f.repo, 'update-ref', '-d', candidate.ref, candidate.oid);
                }
                return scoped.input(cwd, args, input, ignoreAbort, environment);
              },
            }),
          signal,
        ),
      );
      expect((await f.execute(plan, [candidate, alt], [candidate.id, alt.id])).outcomes).toMatchObject([
        { status: 'skipped', message: 'changed' },
        { status: 'deleted' },
      ]);
      expect(raced).toBe(true);
      if (change === 'advanced') expect(git(f.repo, 'rev-parse', candidate.ref)).toBe(next);
      else expect(f.hasRef(f.repo, candidate.ref)).toBe(false);
      expect(f.hasRef(f.repo, alt.ref)).toBe(false);
      expect(fs.existsSync(path.join(f.repo, '.git', 'HEAD.lock'))).toBe(false);
    });

  test('keeps newly assigned worktrees and refuses cleanup while a sequencer operation is active', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'done');
    let plan = await f.inspect();
    const candidate = plan.candidates.find((entry) => entry.name === 'done')!;
    git(f.repo, 'worktree', 'add', path.join(f.root, 'new-worktree'), 'done');
    expect((await f.execute(plan, [candidate])).outcomes[0].status).toBe('skipped');
    fs.writeFileSync(path.join(f.repo, '.git', 'MERGE_HEAD'), `${f.initial}\n`);
    plan = await f.inspect();
    expect(plan.candidates.every((entry) => entry.blocks.some((block) => block.code === 'operation'))).toBe(true);
  });

  test('revalidates protection, open requests, accounts and persisted protection patterns', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'push', 'origin', 'done');
    let plan = await f.inspect();
    let server = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    f.state.openRequests = [{ number: '12', sourceRepository: 'team/repo', sourceBranch: 'done', targetRepository: 'team/repo', targetBranch: 'main' }];
    expect((await f.execute(plan, [server])).outcomes[0]).toMatchObject({ status: 'skipped', message: 'changed' });
    f.state.openRequests = [];
    plan = await f.inspect();
    server = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    f.state.protected.add('done');
    expect((await f.execute(plan, [server])).outcomes[0].status).toBe('skipped');
    f.state.protected.delete('done');
    plan = await f.inspect();
    server = plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')!;
    f.state.account = 'another-account';
    expect((await f.execute(plan, [server])).outcomes[0].status).toBe('skipped');
    plan = await f.inspect();
    const local = plan.candidates.find((entry) => entry.kind === 'local' && entry.name === 'done')!;
    f.preferences.write(f.repo, { protectedPatterns: ['done'] });
    expect((await f.execute(plan, [local])).outcomes[0].status).toBe('skipped');
    expect(f.hasRef(f.server, 'refs/heads/done')).toBe(true);
  });

  test('blocks server deletion on incomplete metadata but continues to propose merged local branches', async (lifecycle) => {
    const f = cleanupFixture(lifecycle);
    git(f.repo, 'branch', 'done');
    git(f.repo, 'push', 'origin', 'done');
    f.state.complete = false;
    const plan = await f.inspect();
    expect(plan.candidates.find((entry) => entry.kind === 'local' && entry.name === 'done')).toMatchObject({ blocks: [], selectedByDefault: true });
    expect(plan.candidates.find((entry) => entry.kind === 'server' && entry.name === 'done')?.blocks.map((block) => block.code)).toContain(
      'unknown-protection',
    );
  });

  test('stops remaining deletions after cancellation while reporting the completed commit point', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'one');
    git(f.repo, 'branch', 'two');
    const controller = new AbortController();
    const context = { ...f.context, signal: AbortSignal.any([lifecycle.signal, controller.signal]), ensureActive: () => controller.signal.throwIfAborted() };
    const plan = await f.inspect();
    const selected = plan.candidates.filter((entry) => ['one', 'two'].includes(entry.name));
    const original = lifecycle.runner.withExclusiveWrite.bind(lifecycle.runner);
    vi.spyOn(lifecycle.runner, 'withExclusiveWrite').mockImplementation((repo, command, work, signal) =>
      original(
        repo,
        command,
        async (scoped) =>
          work({
            ...scoped,
            input: async (...args) => {
              const value = await scoped.input(...args);
              if (command === 'branch-cleanup') controller.abort();
              return value;
            },
          }),
        signal,
      ),
    );
    const result = await f.execute(plan, selected, [], context);
    expect(result.cancelled).toBe(true);
    expect(result.outcomes.map((outcome) => outcome.status)).toEqual(['deleted', 'skipped']);
    expect(f.hasRef(f.repo, selected[1].ref)).toBe(true);
  });

  test('requires an explicit comparison for ambiguous defaults and refuses incomplete histories', async (lifecycle) => {
    const f = cleanupFixture(lifecycle, false);
    git(f.repo, 'branch', 'master');
    git(f.repo, 'branch', 'done');
    let plan = await f.inspect();
    expect(plan.comparisons[0].targetId).toBeNull();
    expect(plan.candidates.find((entry) => entry.name === 'done')?.blocks.map((entry) => entry.code)).toContain('missing-target');
    const target = plan.targets.find((entry) => entry.name === 'main')!;
    plan = await f.inspect({ local: target.id });
    expect(plan.candidates.find((entry) => entry.name === 'done')).toMatchObject({ blocks: [], selectedByDefault: true });
    fs.writeFileSync(path.join(f.repo, '.git', 'shallow'), `${f.initial}\n`);
    plan = await f.inspect({ local: target.id });
    expect(plan.candidates.every((candidate) => candidate.blocks.some((block) => block.code === 'incomplete-history'))).toBe(true);
  });
});
