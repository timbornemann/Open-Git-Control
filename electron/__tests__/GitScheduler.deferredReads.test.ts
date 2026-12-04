import { describe, expect, it, vi } from 'vitest';
import { GitScheduler } from '../GitScheduler';
import { GitRunner } from '../git/GitRunner';

describe('deferred Git reads', () => {
  it('lets a running read finish and coalesces new polling until the last hold releases', async () => {
    const scheduler = new GitScheduler();
    let finish!: () => void;
    let signal!: AbortSignal;
    const running = scheduler.schedule('repo-a', 'background', 'stats', (activeSignal) => {
      signal = activeSignal;
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const releaseFirst = scheduler.deferBackgroundReads();
    const releaseLast = scheduler.deferBackgroundReads();
    const poll = vi.fn(async () => 'clean');
    const stats = vi.fn(async () => 'done');
    const polling = scheduler.schedule('repo-a', 'polling', 'status', poll);
    const joined = scheduler.schedule('repo-a', 'polling', 'status', poll);
    const background = scheduler.schedule('repo-b', 'background', 'stats', stats);
    expect(joined).toBe(polling);
    expect(signal.aborted).toBe(false);
    finish();
    await running;
    releaseFirst();
    releaseFirst();
    expect(poll).not.toHaveBeenCalled();
    expect(stats).not.toHaveBeenCalled();
    releaseLast();
    releaseLast();
    await expect(Promise.all([polling, joined, background])).resolves.toEqual(['clean', 'clean', 'done']);
    expect(poll).toHaveBeenCalledOnce();
    expect(stats).toHaveBeenCalledOnce();
  });

  it('also defers a previously queued poll when its write lane becomes free', async () => {
    const scheduler = new GitScheduler();
    let finish!: () => void;
    const writeGate = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const write = scheduler.schedule('repo', 'write', 'commit', () => writeGate);
    const poll = vi.fn(async () => 'clean');
    const queued = scheduler.schedule('repo', 'polling', 'status', poll);
    const release = scheduler.deferBackgroundReads();
    finish();
    await write;
    expect(poll).not.toHaveBeenCalled();
    release();
    await expect(queued).resolves.toBe('clean');
  });

  it.each(['write', 'interactive', 'preflight', 'network', 'network-read', 'background-fetch'] as const)(
    'leaves %s eligible ahead of a deferred poll',
    async (kind) => {
      const scheduler = new GitScheduler();
      const release = scheduler.deferBackgroundReads();
      const poll = vi.fn(async () => 'clean');
      const queued = scheduler.schedule('repo', 'polling', 'status', poll);
      await expect(scheduler.schedule('repo', kind, kind, async () => 'done')).resolves.toBe('done');
      expect(poll).not.toHaveBeenCalled();
      release();
      await queued;
    },
  );

  it.each(['polling', 'background'] as const)('cancels a held %s immediately and allows the same command to be requested again', async (kind) => {
    const scheduler = new GitScheduler();
    const release = scheduler.deferBackgroundReads();
    const controller = new AbortController();
    const run = vi.fn(async () => 'fresh');
    const queued = scheduler.schedule('repo', kind, 'status', run, { signal: controller.signal });
    controller.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    const retry = scheduler.schedule('repo', kind, 'status', run);
    expect(run).not.toHaveBeenCalled();
    release();
    await expect(retry).resolves.toBe('fresh');
    expect(run).toHaveBeenCalledOnce();
  });

  it('still preempts a queued background read when interactive work arrives', async () => {
    const scheduler = new GitScheduler();
    const release = scheduler.deferBackgroundReads();
    const stats = vi.fn(async () => 'stats');
    const queued = scheduler.schedule('repo', 'background', 'stats', stats);
    const cancelled = expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    await scheduler.schedule('repo', 'interactive', 'diff', async () => 'diff');
    await cancelled;
    release();
    expect(stats).not.toHaveBeenCalled();
  });

  it('drains held work at shutdown while refusing synchronous submissions from the resumed jobs', async () => {
    const runner = new GitRunner();
    const release = runner.deferBackgroundReads();
    const late = vi.fn(async () => 'too late');
    const poll = runner.schedule('repo', 'polling', 'status', async () => {
      runner.deferBackgroundReads();
      await expect(runner.schedule('repo', 'interactive', 'log', late)).rejects.toMatchObject({ name: 'AbortError' });
      return 'clean';
    });
    const stats = runner.schedule('other', 'background', 'stats', async () => 'done');
    expect(runner.getSchedulerDiagnostics()).toHaveLength(0);
    const closing = runner.close();
    await expect(Promise.all([poll, stats, closing])).resolves.toEqual(['clean', 'done', undefined]);
    expect(late).not.toHaveBeenCalled();
    release();
    expect(runner.getSchedulerDiagnostics()).toHaveLength(2);
  });
});
