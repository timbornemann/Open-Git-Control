import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { CommitStatsService } from '../CommitStatsService';
import type { GitService } from '../GitService';

const services: CommitStatsService[] = [];
const createStatsService = (...args: ConstructorParameters<typeof CommitStatsService>) => {
  const service = new CommitStatsService(...args);
  services.push(service);
  return service;
};
const tempDirs: string[] = [];
const createTempCache = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-commit-stats-'));
  tempDirs.push(dir);
  return path.join(dir, 'commit-stats-v1.jsonl');
};

const waitFor = async (predicate: () => boolean) => {
  const deadline = Date.now() + 1000;
  while (!predicate() && Date.now() < deadline) {
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
  }
  expect(predicate()).toBe(true);
};

afterEach(async () => {
  await Promise.all(services.splice(0).map((service) => service.dispose()));
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('CommitStatsService', () => {
  it('persists results and serves cache hits without another stats command', async () => {
    const cachePath = createTempCache();
    const hash = 'a'.repeat(40);
    const getCommitStatsAtPath = vi.fn(async () => ({ files: 2, additions: 10, deletions: 3 }));
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath,
    } as any;
    const firstService = createStatsService(gitService, () => cachePath);
    const updates: any[] = [];
    firstService.onUpdate((update) => {
      if (update.state === 'ready') updates.push(update);
    });

    expect(await firstService.requestStats([hash])).toEqual({
      [hash]: { state: 'queued', stats: null },
    });
    await waitFor(() => updates.length === 1);
    expect(getCommitStatsAtPath).toHaveBeenCalledTimes(1);
    await waitFor(() => !firstService.isRepositoryBusy('C:/repo'));
    expect(fs.readFileSync(cachePath, 'utf8')).toContain(hash);

    const secondGitService = {
      ...gitService,
      getCommitStatsAtPath: vi.fn(),
    } as any;
    const secondService = createStatsService(secondGitService, () => cachePath);
    expect(await secondService.requestStats([hash])).toEqual({
      [hash]: { state: 'ready', stats: { files: 2, additions: 10, deletions: 3 } },
    });
    expect(secondGitService.getCommitStatsAtPath).not.toHaveBeenCalled();
  });

  it('does not reuse a commit statistic from a different repository checkout', async () => {
    const cachePath = createTempCache();
    const hash = 'c'.repeat(40);
    let activeRepo = 'C:/repo-one';
    const getCommitStatsAtPath = vi.fn(async (repo: string) => ({ files: repo.endsWith('one') ? 1 : 2, additions: 1, deletions: 0 }));
    const gitService = {
      getRepoPath: () => activeRepo,
      runCommandAtPath: vi.fn(async (_repo: string, args: string[]) => (args.includes('--show-object-format') ? 'sha1' : '.git')),
      getCommitStatsAtPath,
    } as any;
    const service = createStatsService(gitService, () => cachePath);
    const ready: any[] = [];
    service.onUpdate((update) => update.state === 'ready' && ready.push(update));

    await service.requestStats([hash]);
    await waitFor(() => ready.length === 1);
    activeRepo = 'C:/repo-two';
    service.setActiveRepo(activeRepo);
    expect(await service.requestStats([hash])).toEqual({ [hash]: { state: 'queued', stats: null } });
    await waitFor(() => ready.length === 2);

    expect(getCommitStatsAtPath).toHaveBeenCalledTimes(2);
    expect(ready[1].stats.files).toBe(2);
  });

  it.each([false, true])('keeps renewed requests while interrupted Git reads are closing (switch worktree: %s)', async (switchWorktree) => {
    const cachePath = createTempCache();
    const commonDir = path.dirname(cachePath);
    const hash = 'a'.repeat(40);
    const first = path.join(commonDir, 'first');
    let activeRepo = first;
    let finishRead!: () => void;
    const closing = new Promise<void>((resolve) => {
      finishRead = resolve;
    });
    const stats = { files: 1, additions: 2, deletions: 0 };
    const gitService = {
      getRepoPath: () => activeRepo,
      runCommandAtPath: async (_repo: string, args: string[]) => (args.includes('--show-object-format') ? 'sha1' : commonDir),
      getCommitStatsAtPath: vi
        .fn()
        .mockImplementationOnce(async () => {
          await closing;
          return stats;
        })
        .mockResolvedValue(stats),
    };
    const service = createStatsService(gitService as unknown as GitService, () => cachePath);
    const updates = vi.fn();
    service.onUpdate(updates);
    await service.requestStats([hash]);
    service.interruptBackgroundWork();
    if (switchWorktree) {
      activeRepo = path.join(commonDir, 'second');
      service.setActiveRepo(activeRepo);
    }
    expect(await service.requestStats([hash], 'selected')).toEqual({ [hash]: { state: 'queued', stats: null } });
    await service.requestStats([hash]);
    expect(gitService.getCommitStatsAtPath).toHaveBeenCalledTimes(1);
    finishRead();
    await waitFor(() => !service.isRepositoryBusy(first) && !service.isRepositoryBusy(activeRepo));
    expect(updates).toHaveBeenLastCalledWith({ repoPath: activeRepo, hash, stats, state: 'ready' });
    expect(updates).not.toHaveBeenCalledWith(expect.objectContaining({ state: 'error' }));
    expect(gitService.getCommitStatsAtPath).toHaveBeenCalledTimes(2);
  });

  it('invalidates cached statistics when a shallow boundary changes', async () => {
    const cachePath = createTempCache();
    const repoPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-shallow-stats-'));
    tempDirs.push(repoPath);
    const gitDir = path.join(repoPath, '.git');
    fs.mkdirSync(gitDir);
    const shallowPath = path.join(gitDir, 'shallow');
    fs.writeFileSync(shallowPath, `${'a'.repeat(40)}\n`, 'utf8');
    const hash = 'd'.repeat(40);
    let files = 10;
    const getCommitStatsAtPath = vi.fn(async () => ({ files, additions: 1, deletions: 0 }));
    const gitService = {
      getRepoPath: () => repoPath,
      runCommandAtPath: vi.fn(async (_repo: string, args: string[]) => (args.includes('--show-object-format') ? 'sha1' : '.git')),
      getCommitStatsAtPath,
    } as any;
    const service = createStatsService(gitService, () => cachePath);
    const ready: any[] = [];
    service.onUpdate((update) => update.state === 'ready' && ready.push(update));

    await service.requestStats([hash]);
    await waitFor(() => ready.length === 1);
    files = 2;
    fs.writeFileSync(shallowPath, `${'b'.repeat(40)}\n`, 'utf8');
    expect(await service.requestStats([hash])).toEqual({ [hash]: { state: 'queued', stats: null } });
    await waitFor(() => ready.length === 2);

    expect(getCommitStatsAtPath).toHaveBeenCalledTimes(2);
    expect(ready[1].stats.files).toBe(2);
  });

  it('atomically compacts to the configured most recent entry limit', async () => {
    const cachePath = createTempCache();
    const updates: any[] = [];
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath: vi.fn(async (_repo: string, hash: string) => ({
        files: 1,
        additions: Number.parseInt(hash[0], 16),
        deletions: 0,
      })),
    } as any;
    const service = createStatsService(gitService, () => cachePath, {
      maxEntries: 2,
      compactedEntries: 1,
      maxBytes: 1024 * 1024,
    });
    service.onUpdate((update) => {
      if (update.state === 'ready') updates.push(update);
    });

    for (const char of ['1', '2', '3']) {
      await service.requestStats([char.repeat(40)]);
      await waitFor(() => updates.length === Number(char));
    }

    await waitFor(() => !service.isRepositoryBusy('C:/repo'));
    const lines = fs.readFileSync(cachePath, 'utf8').trim().split(/\r?\n/);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('3'.repeat(40));
    expect(fs.existsSync(`${cachePath}.tmp`)).toBe(false);
    expect(fs.existsSync(`${cachePath}.bak`)).toBe(false);
  });

  it('preserves unsupported schemas and keeps calculations available', async () => {
    const cachePath = createTempCache();
    fs.writeFileSync(cachePath, '{"schema":1}\nnot-json\n', 'utf8');
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath: vi.fn(async () => ({ files: 0, additions: 0, deletions: 0 })),
    } as any;
    const service = createStatsService(gitService, () => cachePath);

    expect(await service.getCachedStats(['b'.repeat(40)])).toEqual({});
    expect(fs.readFileSync(cachePath, 'utf8')).toBe('{"schema":1}\nnot-json\n');
    expect(await service.maintain(true, Date.now())).toBe(false);
  });

  it('promotes selected stats ahead of interrupted background work', async () => {
    const cachePath = createTempCache();
    const backgroundHash = 'a'.repeat(40);
    const selectedHash = 'b'.repeat(40);
    const calls: string[] = [];
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath: vi.fn(async (_repo: string, hash: string, signal: AbortSignal) => {
        calls.push(hash);
        if (hash === backgroundHash && calls.filter((value) => value === backgroundHash).length === 1) {
          await new Promise<void>((_resolve, reject) => {
            signal.addEventListener(
              'abort',
              () => {
                reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
              },
              { once: true },
            );
          });
        }
        return { files: 1, additions: hash === selectedHash ? 2 : 1, deletions: 0 };
      }),
    } as any;
    const service = createStatsService(gitService, () => cachePath, { maxConcurrent: 1 });
    const ready: string[] = [];
    service.onUpdate((update) => {
      if (update.state === 'ready') ready.push(update.hash);
    });

    await service.requestStats([backgroundHash], 'background');
    await waitFor(() => calls.length === 1);
    await service.requestStats([selectedHash], 'selected');
    await waitFor(() => ready.length === 2);

    expect(calls.slice(0, 3)).toEqual([backgroundHash, selectedHash, backgroundHash]);
    expect(ready).toEqual([selectedHash, backgroundHash]);
  });

  it('processes up to three background statistics concurrently', async () => {
    const cachePath = createTempCache();
    const hashes = ['1', '2', '3', '4'].map((char) => char.repeat(40));
    const pending = new Map<string, () => void>();
    const active = new Set<string>();
    let peakActive = 0;
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath: vi.fn(async (_repo: string, hash: string) => {
        active.add(hash);
        peakActive = Math.max(peakActive, active.size);
        await new Promise<void>((resolve) => {
          pending.set(hash, resolve);
        });
        active.delete(hash);
        return { files: 1, additions: 1, deletions: 0 };
      }),
    } as any;
    const service = createStatsService(gitService, () => cachePath);
    const ready: string[] = [];
    service.onUpdate((update) => {
      if (update.state === 'ready') ready.push(update.hash);
    });

    await service.requestStats(hashes, 'background');
    await waitFor(() => pending.size === 3);
    expect(peakActive).toBe(3);
    expect(pending.has(hashes[3])).toBe(false);

    pending.get(hashes[0])?.();
    await waitFor(() => pending.has(hashes[3]));
    for (const resolve of pending.values()) resolve();
    await waitFor(() => ready.length === hashes.length);
  });

  it('publishes each completed statistic before the remaining work finishes', async () => {
    const cachePath = createTempCache();
    const hashes = ['5', '6', '7'].map((char) => char.repeat(40));
    const pending = new Map<string, () => void>();
    const gitService = {
      getRepoPath: () => 'C:/repo',
      runCommandAtPath: vi.fn(async () => 'sha1'),
      getCommitStatsAtPath: vi.fn(async (_repo: string, hash: string) => {
        await new Promise<void>((resolve) => {
          pending.set(hash, resolve);
        });
        return { files: 1, additions: Number.parseInt(hash[0], 16), deletions: 0 };
      }),
    } as any;
    const service = createStatsService(gitService, () => cachePath);
    const ready: string[] = [];
    service.onUpdate((update) => {
      if (update.state === 'ready') ready.push(update.hash);
    });

    await service.requestStats(hashes, 'background');
    await waitFor(() => pending.size === hashes.length);
    pending.get(hashes[1])?.();
    await waitFor(() => ready.length === 1);

    expect(ready).toEqual([hashes[1]]);
    expect(pending.has(hashes[0])).toBe(true);
    expect(pending.has(hashes[2])).toBe(true);

    pending.get(hashes[0])?.();
    pending.get(hashes[2])?.();
    await waitFor(() => ready.length === hashes.length);
  });
});
