import { nativeMessage } from './nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { GitRunner } from '../git/GitRunner';
import { isInside } from '../git/RepositoryPathSafety';
import type { WatchDirectory } from './OpenGitControlAssetWatcher';
import type { WorkingTreeChangeHint } from '../../src/shared/ipc/workingTreeWatch';

const MAX_PORTABLE_DIRECTORIES = 192;
const metadataNames = new Set(['HEAD', 'index', 'config', 'shallow', 'packed-refs', 'refs', 'reftable', 'commondir']);
const normalized = (value: string | Buffer | null) => value?.toString().replace(/\\/g, '/') || '';
const isPublicRef = (name: string) => !name.endsWith('.lock') && (name === 'stash' || /^(heads|remotes|tags)(\/|$)/.test(name));

/** Notifications are hints, never a substitute for stable snapshot validation.
 * Native recursive watches are used on Windows/macOS. On other platforms a
 * bounded set of tracked directories avoids recursively watching dependencies. */
export class WorkingTreeWatcher {
  private readonly controller = new AbortController();
  private readonly watches = new Map<string, fs.FSWatcher>();
  private readonly sourceDirectories = new Set<string>();
  private readonly refDirectories = new Set<string>();
  private timer?: NodeJS.Timeout;
  private topologyTimer?: NodeJS.Timeout;
  private root = '';
  private gitDir = '';
  private commonDir = '';
  private stopped = false;
  private pendingChange: WorkingTreeChangeHint = {};
  private topologyRunning = false;
  recursive = false;

  constructor(
    private readonly repoPath: string,
    private readonly git: Pick<GitRunner, 'run' | 'runBuffer'>,
    private readonly onChange: (change: WorkingTreeChangeHint) => void,
    private readonly createWatcher: WatchDirectory = (directory, options, listener) => fs.watch(directory, options, listener),
    private readonly nativeRecursive = process.platform === 'win32' || process.platform === 'darwin',
  ) {}

  async start(): Promise<void> {
    try {
      // Use rev-parse's normal scheduler priority. Discarding this one-time
      // read for foreground history work would leave the subscription unarmed.
      const directories = (
        await this.git.run(this.repoPath, ['rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir'], { signal: this.controller.signal })
      )
        .trim()
        .split(/\r?\n/);
      if (directories.length !== 2 || directories.some((directory) => !path.isAbsolute(directory)))
        throw new NativeMessageError('backend.workingTreeWatcher.invalidGitDirectories');
      [this.root, this.gitDir, this.commonDir] = await Promise.all([this.repoPath, ...directories].map((directory) => fs.promises.realpath(directory)));
      if (this.stopped) return;
      const bare = this.root === this.gitDir;
      if (!bare) {
        this.recursive = this.nativeRecursive && this.add(this.root, true, this.worktreeChanged);
        if (!this.recursive) this.add(this.root, false, this.worktreeChanged);
      }
      for (const directory of new Set([this.gitDir, this.commonDir])) this.add(directory, false, this.metadataChanged);
      await this.watchRefs();
      this.watchReftable();
      if (!bare && !this.recursive) await this.watchTrackedDirectories();
    } catch {
      if (!this.stopped) this.notify(true);
    }
  }

  dispose(): void {
    this.stopped = true;
    this.controller.abort();
    clearTimeout(this.timer);
    clearTimeout(this.topologyTimer);
    for (const watcher of this.watches.values()) watcher.close();
    this.watches.clear();
    this.sourceDirectories.clear();
    this.refDirectories.clear();
  }

  private add(directory: string, recursive: boolean, changed: (name: string, event: fs.WatchEventType) => void): boolean {
    if (this.stopped || this.watches.has(directory)) return false;
    try {
      const watcher = this.createWatcher(directory, { persistent: false, recursive, encoding: 'utf8' }, (event, name) => {
        if (!this.stopped && this.watches.get(directory) === watcher) changed(normalized(name), event);
      });
      watcher.on('error', () => {
        if (this.watches.get(directory) !== watcher) return;
        watcher.close();
        this.watches.delete(directory);
        this.sourceDirectories.delete(directory);
        this.refDirectories.delete(directory);
        if (directory === this.root) this.recursive = false;
        this.notify(true, isInside(path.join(this.commonDir, 'refs'), directory, true) || directory === path.join(this.commonDir, 'reftable'));
      });
      this.watches.set(directory, watcher);
      return true;
    } catch {
      return false;
    }
  }

  private worktreeChanged = (name: string, event: fs.WatchEventType) => {
    if (name.split('/').some((part) => part.toLowerCase() === '.git')) {
      if (name === '.git' && (event === 'rename' || this.gitDir !== path.join(this.root, '.git'))) this.notify(true);
      return;
    }
    this.notify(!name);
    if (!this.recursive && name) void this.watchSourceDirectory(path.join(this.root, name));
  };
  private metadataChanged = (name: string, event: fs.WatchEventType) => {
    if (name && !metadataNames.has(name.split('/')[0])) return;
    if (event === 'change' && (name === 'refs' || name === 'reftable') && this.watches.has(path.join(this.commonDir, name))) return;
    this.notify(!name, !name || ['HEAD', 'packed-refs', 'shallow', 'refs', 'reftable'].includes(name));
    if (!name || name === 'refs') {
      if (name) this.dropRefWatches(path.join(this.commonDir, 'refs'));
      void this.watchRefs();
    }
    if (!name || name === 'reftable') {
      if (name) this.dropRefWatches(path.join(this.commonDir, 'reftable'));
      this.watchReftable();
    }
    if ((!name || name === 'index') && !this.recursive && !this.topologyTimer) {
      this.topologyTimer = setTimeout(() => {
        this.topologyTimer = undefined;
        void this.watchTrackedDirectories();
      }, 750);
      this.topologyTimer.unref?.();
    }
  };
  private watchReftable(): void {
    this.add(path.join(this.commonDir, 'reftable'), false, (name) => {
      if (!name || name === 'tables.list') this.notify(!name, true);
    });
  }

  private dropRefWatches(directory: string): void {
    for (const [watched, watcher] of this.watches) {
      if (!isInside(directory, watched, true)) continue;
      this.watches.delete(watched);
      this.refDirectories.delete(watched);
      watcher.close();
    }
  }

  private async notifyRefFileChange(file: string): Promise<void> {
    try {
      // Creating a lock also changes its parent directory's mtime on Windows.
      // The directory watch reports the actual ref separately when Git commits it.
      if ((await fs.promises.lstat(file)).isDirectory()) return;
    } catch {
      // A file that disappeared before stat may have been deleted or replaced.
    }
    this.notify(false, true);
  }

  private async watchRefs(directory = path.join(this.commonDir, 'refs'), prefix = ''): Promise<void> {
    if (this.stopped || this.watches.has(directory) || this.refDirectories.size >= MAX_PORTABLE_DIRECTORIES) return;
    try {
      if (
        !(await fs.promises.lstat(directory)).isDirectory() ||
        this.stopped ||
        this.watches.has(directory) ||
        this.refDirectories.size >= MAX_PORTABLE_DIRECTORIES
      )
        return;
      const relative = (name: string) => (prefix ? `${prefix}/${name}` : name);
      const changed = (name: string, event: fs.WatchEventType) => {
        if (!name) return this.notify(true, true);
        if (!isPublicRef(relative(name))) return;
        const child = path.join(directory, name);
        if (event === 'change') {
          if (!this.refDirectories.has(child)) void this.notifyRefFileChange(child);
          return;
        }
        this.notify(false, true);
        if (this.refDirectories.has(directory)) {
          if (this.refDirectories.has(child)) this.dropRefWatches(child);
          void this.watchRefs(child, relative(name));
        }
      };
      if (!prefix && this.add(directory, true, changed)) return;
      if (!this.add(directory, false, changed)) return;
      this.refDirectories.add(directory);
      for (const entry of await fs.promises.readdir(directory, { withFileTypes: true })) {
        if (entry.isDirectory() && isPublicRef(relative(entry.name))) await this.watchRefs(path.join(directory, entry.name), relative(entry.name));
      }
    } catch {
      // Git creates and removes loose-ref directories as branches come and go.
    }
  }
  private async watchSourceDirectory(directory: string): Promise<void> {
    if (this.stopped || this.sourceDirectories.size >= MAX_PORTABLE_DIRECTORIES) return;
    try {
      const physical = await fs.promises.realpath(directory);
      if (this.stopped || !isInside(this.root, physical) || !(await fs.promises.stat(physical)).isDirectory()) return;
      if (
        path
          .relative(this.root, physical)
          .split(path.sep)
          .some((part) => part.toLowerCase() === '.git')
      )
        return;
      if (this.sourceDirectories.size >= MAX_PORTABLE_DIRECTORIES) return;
      if (
        this.add(physical, false, (name) => {
          this.notify(!name);
          if (name) void this.watchSourceDirectory(path.join(physical, name));
        })
      )
        this.sourceDirectories.add(physical);
    } catch {
      // Missing, renamed and external symlink targets do not create watches.
    }
  }
  private async watchTrackedDirectories(): Promise<void> {
    if (this.stopped || this.topologyRunning) return;
    this.topologyRunning = true;
    try {
      const raw = await this.git.runBuffer(this.repoPath, ['ls-files', '--cached', '-z'], {
        signal: this.controller.signal,
        requestedKind: 'background',
        maxBytes: 16 * 1024 * 1024,
        tooLargeMessage: nativeMessage('output.workingTreeWatcher.trackedPathsExceedWatchLimit'),
      });
      const parents = new Set(
        raw
          .toString()
          .split('\0')
          .filter(Boolean)
          .map((file) => path.dirname(file)),
      );
      for (const directory of [...parents].slice(0, MAX_PORTABLE_DIRECTORIES)) {
        if (this.stopped) break;
        await this.watchSourceDirectory(path.resolve(this.root, directory));
      }
    } catch {
      if (!this.stopped) this.notify(true);
    } finally {
      this.topologyRunning = false;
    }
  }
  private notify(rescan: boolean, refsChanged = false) {
    if (this.stopped) return;
    if (rescan) this.pendingChange.rescan = true;
    if (refsChanged) this.pendingChange.refsChanged = true;
    // At most one event per burst, with a bounded wait even during a build.
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      const change = this.pendingChange;
      this.pendingChange = {};
      if (!this.stopped) this.onChange(change);
    }, 150);
    this.timer.unref?.();
  }
}
