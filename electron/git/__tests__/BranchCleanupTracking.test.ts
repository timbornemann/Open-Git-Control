import { randomUUID } from 'node:crypto';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { pruneCleanupTracking } from '../branchCleanupDeletion';
import type { CleanupEndpoint } from '../branchCleanupModel';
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

function trackingFixture() {
  const { repo, initial, root } = fixture(lifecycle);
  const endpoint: CleanupEndpoint = {
    id: 'origin',
    remoteName: 'origin',
    url: path.join(root, 'origin.git'),
    canDelete: true,
    canIsolate: true,
    fetchUrl: true,
    connectionId: null,
    credentialGeneration: null,
  };
  git(repo, 'remote', 'add', 'origin', endpoint.url);
  const changed = git(repo, 'commit-tree', 'HEAD^{tree}', '-p', initial, '-m', 'new tip');
  const runner = lifecycle.runner;
  const configuration = () => runner.run(repo, ['config', '--null', '--list']);
  const commands: string[] = [];
  const beforeUpdate = vi.fn();
  const exclusive = runner.withExclusiveWrite.bind(runner);
  vi.spyOn(runner, 'withExclusiveWrite').mockImplementation((cwd, command, work) =>
    exclusive(cwd, command, (scoped) =>
      work({
        ...scoped,
        run: async (...args) => {
          commands.push(args[1][0]);
          return scoped.run(...args);
        },
        input: async (...args) => {
          commands.push(args[1][0]);
          beforeUpdate();
          return scoped.input(...args);
        },
      }),
    ),
  );
  return { repo, initial, changed, endpoint, runner, configuration, commands, beforeUpdate };
}

const test = (name: string, work: () => Promise<void>) => it(name, () => lifecycle.track(Promise.resolve().then(work)), 30_000);

test('prunes 100 matching tracking refs in one transaction and preserves excluded, changed, symbolic and unrelated refs', async () => {
  const { repo, initial, changed, endpoint, runner, configuration, commands } = trackingFixture();
  git(repo, 'config', '--add', 'remote.origin.fetch', '^refs/heads/keep/*');
  git(repo, 'config', '--add', 'remote.origin.fetch', '+refs/heads/topic/*:refs/remotes/extra/*');
  const names = Array.from({ length: 100 }, (_, i) => `topic/${i}`);
  const untouched = ['origin/keep/one', 'origin/unselected', 'other/topic/1', 'origin/nested/child'];
  const create = [...names.map((name) => `origin/${name}`), 'origin/topic/$&', 'extra/$&', ...untouched];
  await runner.runWithInput(repo, ['update-ref', '--stdin'], create.map((name) => `create refs/remotes/${name} ${initial}\n`).join(''));
  git(repo, 'update-ref', 'refs/remotes/origin/changed', changed);
  git(repo, 'symbolic-ref', 'refs/remotes/origin/alias', 'refs/heads/main');
  const branches = [...names, 'topic/$&', 'keep/one', 'changed', 'alias', 'nested', 'missing'].map((name) => ({ name, oid: initial }));
  const config = await configuration();
  await pruneCleanupTracking(runner, repo, { ...endpoint, fetchUrl: false }, branches, config);
  expect(commands).toEqual([]);
  await pruneCleanupTracking(runner, repo, endpoint, branches, config);
  expect(commands).toEqual(['config', 'for-each-ref', 'update-ref']);
  const remaining = git(repo, 'for-each-ref', '--format=%(refname:strip=2)', 'refs/remotes/').split(/\r?\n/);
  expect(remaining.sort()).toEqual([...untouched, 'origin/alias', 'origin/changed'].sort());
  expect(git(repo, 'symbolic-ref', 'refs/remotes/origin/alias')).toBe('refs/heads/main');
  expect(git(repo, 'rev-parse', 'refs/remotes/origin/changed')).toBe(changed);
});

test('honours the old OID when a tracking ref advances between inspection and deletion', async () => {
  const { repo, initial, changed, endpoint, runner, configuration, beforeUpdate } = trackingFixture();
  const ref = 'refs/remotes/origin/topic';
  git(repo, 'update-ref', ref, initial);
  beforeUpdate.mockImplementationOnce(() => git(repo, 'update-ref', ref, changed, initial));
  await pruneCleanupTracking(runner, repo, endpoint, [{ name: 'topic', oid: initial }], await configuration());
  expect(git(repo, 'rev-parse', ref)).toBe(changed);
});
