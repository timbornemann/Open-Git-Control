import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import { GitScheduler } from '../GitScheduler';
import { BackgroundFetchPreemptedError } from '../git/BackgroundFetchPreemptedError';
import { configureFixtureRepository } from '../git/__tests__/gitFixtureHistory';

function removeFixture(root: string) {
  if (dirname(resolve(root)) !== resolve(tmpdir()) || !basename(root).startsWith('ogc-scheduler-init-')) throw new Error('Unsafe scheduler fixture cleanup');
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

function git(cwd: string, ...args: string[]) {
  execFileSync('git', args, { cwd, windowsHide: true });
}

function createInitialCommit(repo: string) {
  configureFixtureRepository(repo, 'Scheduler Test', 'scheduler@example.invalid');
  git(repo, 'commit', '--allow-empty', '--quiet', '-m', 'Initial');
}

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

it('preserves pending writes across init when the next request comes from a new linked worktree', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ogc-scheduler-init-'));
  const repo = join(root, 'main');
  const linked = join(root, 'linked');
  const other = join(root, 'independent');
  const scheduler = new GitScheduler();
  const initialize = gate();
  const finishFirstWrite = gate();
  const started: string[] = [];
  try {
    mkdirSync(repo);
    mkdirSync(other);
    git(other, 'init', '--quiet');
    const init = scheduler.schedule(repo, 'write', 'init', async () => {
      await initialize.promise;
      git(repo, 'init', '--quiet', '--template=');
    });
    const first = scheduler.schedule(repo, 'write', 'first', async () => {
      started.push('first');
      await finishFirstWrite.promise;
    });
    const second = scheduler.schedule(repo, 'write', 'second', async () => {
      started.push('second');
    });
    initialize.release();
    await init;
    createInitialCommit(repo);
    git(repo, 'worktree', 'add', '--quiet', '--detach', linked, 'HEAD');

    const worktreeWrite = scheduler.schedule(linked, 'write', 'linked', async () => {
      started.push('linked');
    });
    await scheduler.schedule(other, 'write', 'independent', async () => {
      started.push('independent');
    });
    expect([...started]).toEqual(['first', 'independent']);
    expect(scheduler.isRepositoryBusy(linked)).toBe(true);

    finishFirstWrite.release();
    await Promise.all([first, second, worktreeWrite]);
    expect(started).toEqual(['first', 'independent', 'second', 'linked']);
    expect(scheduler.isRepositoryBusy(repo)).toBe(false);
    expect(scheduler.isRepositoryBusy(linked)).toBe(false);
  } finally {
    initialize.release();
    finishFirstWrite.release();
    await scheduler.close();
    removeFixture(root);
  }
}, 20_000);

it.each(['scheduling another write', 'finishing the old worktree write'])(
  'merges active queues and preserves their order when %s reveals the common directory',
  async (discovery) => {
    const root = mkdtempSync(join(tmpdir(), 'ogc-scheduler-init-'));
    const repo = join(root, 'main');
    const linked = join(root, 'linked');
    const scheduler = new GitScheduler();
    const finishMain = gate();
    const finishLinked = gate();
    const started: string[] = [];
    // Requests from different queues can arrive within the same millisecond.
    const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    const write = (cwd: string, command: string, hold?: Promise<void>) =>
      scheduler.schedule(cwd, 'write', command, async () => {
        started.push(command);
        await hold;
      });
    try {
      mkdirSync(repo);
      mkdirSync(linked);
      git(repo, 'init', '--quiet', '--template=');
      createInitialCommit(repo);

      const activeMain = write(repo, 'active main', finishMain.promise);
      const activeLinked = write(linked, 'active future worktree', finishLinked.promise);
      const expectedActive = ['active main', 'active future worktree'];
      expect([...started]).toEqual(expectedActive);
      const mainFirst = write(repo, 'main first');
      const linkedSecond = write(linked, 'linked second');
      const mainThird = write(repo, 'main third');
      const controller = new AbortController();
      const poll = vi.fn(async () => 'status');
      const cancellation = vi.fn();
      const polling = scheduler.schedule(linked, 'polling', 'status', poll, { signal: controller.signal }).catch(cancellation);
      git(repo, 'worktree', 'add', '--quiet', '--detach', linked, 'HEAD');
      let afterLink: Promise<void> | undefined;
      if (discovery === 'scheduling another write') {
        afterLink = write(linked, 'after linking');
        finishMain.release();
        await activeMain;
      } else {
        finishLinked.release();
        await activeLinked;
      }
      expect([...started]).toEqual(expectedActive);
      expect(scheduler.isRepositoryBusy(repo)).toBe(true);

      controller.abort();
      await Promise.resolve();
      expect(cancellation).toHaveBeenCalledWith(expect.objectContaining({ name: 'AbortError' }));
      afterLink ??= write(linked, 'after linking');
      finishMain.release();
      finishLinked.release();
      await Promise.all([activeMain, activeLinked, mainFirst, linkedSecond, mainThird, afterLink, polling]);
      expect(started).toEqual([...expectedActive, 'main first', 'linked second', 'main third', 'after linking']);
      expect(poll).not.toHaveBeenCalled();
    } finally {
      clock.mockRestore();
      finishMain.release();
      finishLinked.release();
      await scheduler.close();
      removeFixture(root);
    }
  },
  20_000,
);

it('preempts a fetch inherited from a new worktree and waits for it to exit before a queued write', async () => {
  const root = mkdtempSync(join(tmpdir(), 'ogc-scheduler-init-'));
  const repo = join(root, 'main');
  const linked = join(root, 'linked');
  const finishRead = gate();
  const finishFetch = gate();
  const scheduler = new GitScheduler();
  try {
    mkdirSync(repo);
    mkdirSync(linked);
    git(repo, 'init', '--quiet', '--template=');
    createInitialCommit(repo);
    let fetchSignal!: AbortSignal;
    const fetch = scheduler
      .schedule(linked, 'background-fetch', 'fetch', (signal) => {
        fetchSignal = signal;
        return finishFetch.promise;
      })
      .catch((error: unknown) => error);
    const read = scheduler.schedule(repo, 'interactive', 'log', () => finishRead.promise);
    const add = vi.fn(async () => {});
    const write = scheduler.schedule(repo, 'write', 'add', add);
    expect(fetchSignal.aborted).toBe(false);
    git(repo, 'worktree', 'add', '--quiet', '--detach', linked, 'HEAD');

    finishRead.release();
    await read;
    expect(fetchSignal.reason).toBeInstanceOf(BackgroundFetchPreemptedError);
    expect(add).not.toHaveBeenCalled();
    finishFetch.release();
    expect(await fetch).toBe(fetchSignal.reason);
    await write;
    expect(add).toHaveBeenCalledOnce();
  } finally {
    finishRead.release();
    finishFetch.release();
    await scheduler.close();
    removeFixture(root);
  }
}, 20_000);
