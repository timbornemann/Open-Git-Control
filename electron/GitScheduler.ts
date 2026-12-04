import { createAbortError } from './git/GitProcessFailure';
import * as path from 'path';
import { repositoryCommonDirectory, physicalPathKey } from './git/RepositoryCommonDirectory';
import { BackgroundFetchPreemptedError } from './git/BackgroundFetchPreemptedError';

export type GitJobKind = 'write' | 'interactive' | 'polling' | 'background' | 'preflight' | 'network' | 'network-read' | 'background-fetch';

export type GitSchedulerDiagnostic = {
  repoPath: string;
  kind: GitJobKind;
  command: string;
  durationMs: number;
  queueWaitMs: number;
  resultBytes: number;
  aborted: boolean;
  timestamp: number;
};

type QueueEntry<T> = {
  state: RepoState;
  repoPath: string;
  sequence: number;
  kind: GitJobKind;
  command: string;
  coalesceKey: string | null;
  controller: AbortController;
  run: (signal: AbortSignal) => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  promise: Promise<T>;
  enqueuedAt: number;
};

type RepoState = {
  queue: QueueEntry<unknown>[];
  // Two previously independent folders can already have running writes when
  // their common directory is discovered. Each owns its lane until it settles.
  active: Set<QueueEntry<unknown>>;
};

const PRIORITY: Record<GitJobKind, number> = {
  write: 0,
  interactive: 1,
  polling: 2,
  background: 3,
  preflight: 3,
  // Network jobs run in their own lane and are picked by kind, so this value
  // only affects tie-break ordering among queued jobs.
  network: 4,
  'network-read': 4,
  'background-fetch': 5,
};

const MAX_CONCURRENT_READS = 4;
const MAX_BACKGROUND_READS = 3;

const isNetwork = ({ kind }: QueueEntry<unknown>) => kind === 'network' || kind === 'network-read' || kind === 'background-fetch';
const compareJobs = (a: QueueEntry<unknown>, b: QueueEntry<unknown>) => PRIORITY[a.kind] - PRIORITY[b.kind] || a.sequence - b.sequence;
const isBusy = (state?: RepoState) => Boolean(state && (state.queue.length || state.active.size));
const pathKey = (value: string) => {
  const resolved = path.resolve(value);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
};
const abortError = (): Error => createAbortError('backend.gitScheduler.gitOperationAborted');

export class GitScheduler {
  private readonly queuesByPath = new Map<string, RepoState>();
  private readonly provisionalQueues = new Map<string, RepoState>();
  private readonly coalesced = new Map<string, Promise<unknown>>();
  private readonly backgroundReadHolds = new Set<() => void>();
  private nextSequence = 0;
  private readonly diagnostics: GitSchedulerDiagnostic[] = [];
  private closing: Promise<void> | undefined;

  /** Prevent new polling and background reads from starting until all holders release. */
  deferBackgroundReads(): () => void {
    const release = () => {
      if (this.backgroundReadHolds.delete(release) && this.backgroundReadHolds.size === 0) this.pumpQueuedRepositories();
    };
    if (!this.closing) this.backgroundReadHolds.add(release);
    return release;
  }

  /** Stop accepting work and finish accepted jobs before Electron exits. */
  close(): Promise<void> {
    if (this.closing) return this.closing;
    const pending = new Set<Promise<unknown>>();
    for (const state of new Set(this.queuesByPath.values())) {
      for (const entry of [...state.queue, ...state.active]) pending.add(entry.promise);
    }
    // Accepted writes keep their exclusive lane and are never interrupted.
    // In-flight reads must settle too: quitting during Windows process
    // creation can otherwise leave an inherited, suspended Git child behind.
    this.closing = Promise.allSettled(pending).then(() => undefined);
    if (this.backgroundReadHolds.size) {
      this.backgroundReadHolds.clear();
      this.pumpQueuedRepositories();
    }
    return this.closing;
  }

  schedule<T>(
    repoPath: string,
    kind: GitJobKind,
    command: string,
    run: (signal: AbortSignal) => Promise<T>,
    options: { coalesceKey?: string; signal?: AbortSignal } = {},
  ): Promise<T> {
    if (this.closing) return Promise.reject(abortError());
    const state = this.getState(repoPath);
    const coalesceKey = kind === 'polling' ? `${physicalPathKey(repoPath)}\0${options.coalesceKey || command}` : null;
    if (coalesceKey) {
      const existing = this.coalesced.get(coalesceKey);
      if (existing) return existing as Promise<T>;
    }

    const controller = new AbortController();
    let resolveEntry!: (value: T) => void;
    let rejectEntry!: (error: unknown) => void;
    const promise = new Promise<T>((resolve, reject) => {
      resolveEntry = resolve;
      rejectEntry = reject;
    });
    const entry: QueueEntry<T> = {
      state,
      repoPath,
      sequence: this.nextSequence++,
      kind,
      command,
      coalesceKey,
      controller,
      run,
      resolve: resolveEntry,
      reject: rejectEntry,
      promise,
      enqueuedAt: Date.now(),
    };

    if (options.signal) {
      if (options.signal.aborted) {
        controller.abort();
      } else {
        options.signal.addEventListener(
          'abort',
          () => {
            controller.abort();
            // Reject a still-queued job immediately instead of waiting for the
            // blocking job to finish and the next pump() to sweep it out.
            this.rejectIfQueued(entry as QueueEntry<unknown>);
          },
          { once: true },
        );
      }
    }

    state.queue.push(entry as QueueEntry<unknown>);
    state.queue.sort(compareJobs);
    if (coalesceKey) this.coalesced.set(coalesceKey, promise);
    this.preemptBackground(entry.state, [kind], true);
    this.pump(entry.state);
    return promise;
  }

  getDiagnostics(): GitSchedulerDiagnostic[] {
    return [...this.diagnostics];
  }
  isRepositoryBusy(repoPath: string, commonDirectory?: string): boolean {
    // Inspect known queues without touching a potentially disconnected filesystem.
    if (isBusy(this.queuesByPath.get(pathKey(repoPath)))) return true;
    if (!commonDirectory) return false;
    const common = pathKey(commonDirectory);
    // A health probe may see the new .git directory while init still owns the
    // folder's provisional queue and the linked worktree has never submitted a job.
    return isBusy(this.queuesByPath.get(common)) || (path.basename(common) === '.git' && isBusy(this.provisionalQueues.get(path.dirname(common))));
  }

  private getState(repoPath: string): RepoState {
    this.resolveProvisionalQueues();
    const lexical = pathKey(repoPath);
    const known = this.queuesByPath.get(lexical);
    if (known) return known;
    const common = repositoryCommonDirectory(repoPath);
    const key = common ? pathKey(common) : physicalPathKey(repoPath);
    const state = this.queuesByPath.get(key) ?? { queue: [], active: new Set<QueueEntry<unknown>>() };
    this.queuesByPath.set(key, state);
    this.queuesByPath.set(lexical, state);
    if (!common) this.provisionalQueues.set(key, state);
    return state;
  }

  // Only folders with accepted work and no confirmed Git directory need probing.
  // Resolve before admission and before releasing a lane: the next caller may
  // come from a different worktree, or there may already be queued work.
  private resolveProvisionalQueues(): void {
    for (const [folder, state] of this.provisionalQueues) {
      if (!isBusy(state)) {
        this.provisionalQueues.delete(folder);
        for (const [alias, queue] of this.queuesByPath) if (queue === state) this.queuesByPath.delete(alias);
        continue;
      }
      const common = repositoryCommonDirectory(folder);
      if (!common) continue;
      this.provisionalQueues.delete(folder);
      const key = pathKey(common);
      const shared = this.queuesByPath.get(key);
      if (!shared || shared === state) {
        this.queuesByPath.set(key, state);
        continue;
      }
      for (const entry of state.active) {
        entry.state = shared;
        shared.active.add(entry);
      }
      for (const entry of state.queue) {
        entry.state = shared;
        shared.queue.push(entry);
      }
      state.active.clear();
      state.queue.length = 0;
      shared.queue.sort(compareJobs);
      for (const [alias, queue] of this.queuesByPath) if (queue === state) this.queuesByPath.set(alias, shared);
      // Previously independent foreground work may now be blocked by a background
      // job. Yield its active lane normally and preserve the accepted queue.
      this.preemptBackground(
        shared,
        shared.queue.map((entry) => entry.kind),
        false,
      );
    }
  }

  private rejectIfQueued(entry: QueueEntry<unknown>): void {
    const state = entry.state;
    const index = state.queue.indexOf(entry);
    if (index < 0) return; // already started (or already removed)
    state.queue.splice(index, 1);
    this.finishCoalesced(entry);
    entry.reject(abortError());
  }

  private preemptBackground(state: RepoState, foreground: GitJobKind[], includeQueued: boolean): void {
    const write = foreground.includes('write');
    const interruptReads = write || foreground.includes('interactive');
    const interruptFetch = write || foreground.includes('network') || foreground.includes('network-read');
    if (!interruptReads && !interruptFetch) return;

    const interrupt = (entry: QueueEntry<unknown>): Error | undefined => {
      let reason: Error;
      if (interruptFetch && entry.kind === 'background-fetch') reason = new BackgroundFetchPreemptedError();
      else if ((interruptReads && entry.kind === 'background') || (write && entry.kind === 'preflight')) reason = abortError();
      else return;
      entry.controller.abort(reason);
      return reason;
    };
    for (const entry of state.active) interrupt(entry);
    if (includeQueued) {
      state.queue = state.queue.filter((entry) => {
        const reason = interrupt(entry);
        if (!reason) return true;
        entry.reject(reason);
        return false;
      });
    }
  }

  private pumpQueuedRepositories(): void {
    for (const state of new Set(this.queuesByPath.values())) {
      if (state.queue.length) this.pump(state);
    }
  }

  private pump(state: RepoState): void {
    state.queue = state.queue.filter((entry) => {
      if (!entry.controller.signal.aborted) return true;
      this.finishCoalesced(entry);
      entry.reject(abortError());
      return false;
    });

    while (state.queue.length) {
      // Starting a job can synchronously enqueue other jobs. Recheck all lanes
      // before each dispatch, including jobs inherited from another worktree.
      const index = this.nextRunnableIndex(state);
      if (index < 0) return;
      const [entry] = state.queue.splice(index, 1);
      void this.execute(entry);
    }
  }

  private nextRunnableIndex(state: RepoState): number {
    const active = [...state.active];
    const activeWrite = active.some((entry) => entry.kind === 'write');
    const write = state.queue.findIndex((entry) => entry.kind === 'write');
    if (!active.some(isNetwork)) {
      // Pure remote reads can overlap local writes. Fetch/push mutate refs and
      // can share their lane only with local reads.
      const remoteRead = state.queue.findIndex((entry) => entry.kind === 'network-read');
      if (remoteRead >= 0) return remoteRead;
      if (!activeWrite && write < 0) {
        const network = state.queue.findIndex(isNetwork);
        if (network >= 0) return network;
      }
    }
    if (activeWrite) return -1;
    const reads = active.filter((entry) => !isNetwork(entry));
    if (write >= 0 && !active.some((entry) => entry.kind === 'network' || entry.kind === 'background-fetch')) {
      // A cancelled read/fetch keeps its lane until its process has exited.
      return reads.length ? -1 : write;
    }
    if (reads.length >= MAX_CONCURRENT_READS) return -1;
    const backgroundCount = reads.filter((entry) => entry.kind === 'background' || entry.kind === 'preflight').length;
    const hasInteractive = reads.some((entry) => entry.kind === 'interactive');
    return state.queue.findIndex((entry) => {
      if (entry.kind === 'write' || isNetwork(entry)) return false;
      if (this.backgroundReadHolds.size && (entry.kind === 'polling' || entry.kind === 'background')) return false;
      if (entry.kind === 'background' || entry.kind === 'preflight') return !hasInteractive && backgroundCount < MAX_BACKGROUND_READS;
      return true;
    });
  }

  private async execute(entry: QueueEntry<unknown>): Promise<void> {
    entry.state.active.add(entry);
    const startedAt = Date.now();
    let aborted = false;
    let resultBytes = 0;
    try {
      if (entry.controller.signal.aborted) throw abortError();
      const value = await entry.run(entry.controller.signal);
      if (entry.kind === 'background-fetch') entry.controller.signal.throwIfAborted();
      if (typeof value === 'string') resultBytes = Buffer.byteLength(value);
      entry.resolve(value);
    } catch (error) {
      aborted = entry.controller.signal.aborted || (error as any)?.name === 'AbortError';
      const reason = entry.controller.signal.reason;
      entry.reject(aborted ? (reason instanceof BackgroundFetchPreemptedError ? reason : abortError()) : error);
    } finally {
      this.resolveProvisionalQueues();
      entry.state.active.delete(entry);
      this.finishCoalesced(entry);
      this.diagnostics.push({
        repoPath: entry.repoPath,
        kind: entry.kind,
        command: entry.command,
        durationMs: Date.now() - startedAt,
        queueWaitMs: startedAt - entry.enqueuedAt,
        resultBytes,
        aborted,
        timestamp: Date.now(),
      });
      if (this.diagnostics.length > 100) {
        this.diagnostics.splice(0, this.diagnostics.length - 100);
      }
      this.pump(entry.state);
    }
  }

  private finishCoalesced(entry: QueueEntry<unknown>): void {
    if (entry.coalesceKey && this.coalesced.get(entry.coalesceKey) === entry.promise) {
      this.coalesced.delete(entry.coalesceKey);
    }
  }
}
