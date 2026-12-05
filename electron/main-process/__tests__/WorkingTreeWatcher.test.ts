import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkingTreeWatcher } from '../WorkingTreeWatcher';
import { GitRunner } from '../../git/GitRunner';
import type { WatchDirectory } from '../OpenGitControlAssetWatcher';

type Watched = {
  directory: string;
  recursive: boolean;
  events: EventEmitter;
  close: ReturnType<typeof vi.fn>;
  change: (name: string | null, event?: fs.WatchEventType) => void;
};
let root: string, repo: string, gitDir: string, commonDir: string;
let watches: Watched[], monitors: WorkingTreeWatcher[];
const changed = vi.fn();
const directory = (...parts: string[]) => {
  const name = path.join(...parts);
  fs.mkdirSync(name, { recursive: true });
  return name;
};
const watch: WatchDirectory = (directory, options, callback) => {
  const events = new EventEmitter();
  const close = vi.fn();
  const watched = {
    directory,
    recursive: Boolean(options.recursive),
    events,
    close,
    change: (name: string | null, event: fs.WatchEventType = 'rename') => callback(event, name),
  };
  watches.push(watched);
  return Object.assign(events, { close }) as unknown as fs.FSWatcher;
};
function fixture(recursive = true, files = ['src/file.txt'], create: WatchDirectory = watch) {
  const git = { run: vi.fn(async () => `${gitDir}\n${commonDir}\n`), runBuffer: vi.fn(async () => Buffer.from(files.join('\0') + '\0')) };
  const monitor = new WorkingTreeWatcher(repo, git as any, changed, create, recursive);
  monitors.push(monitor);
  return { monitor, git };
}
const at = (name: string) => watches.find((entry) => entry.directory === name)!;
const flush = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  // Use the watcher's native resolution: unlike realpathSync, it also expands
  // Windows 8.3 temp paths, as well as macOS /var -> /private/var aliases.
  root = await fs.promises.realpath(fs.mkdtempSync(path.join(os.tmpdir(), 'ogc-working-watch-')));
  repo = directory(root, 'repo');
  gitDir = directory(repo, '.git');
  commonDir = gitDir;
  directory(commonDir, 'refs', 'heads', 'feature');
  directory(repo, 'src');
  fs.writeFileSync(path.join(gitDir, 'HEAD'), 'ref: refs/heads/feature/current\n');
  watches = [];
  monitors = [];
  changed.mockReset();
});
afterEach(async () => {
  for (const monitor of monitors) monitor.dispose();
  await flush();
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  vi.useRealTimers();
});

describe('native working tree change hints', () => {
  it('still arms the ref watch when a foreground history read arrives during repository activation', async () => {
    const git = new GitRunner(async (_file, args) => ({ stdout: args[0] === 'rev-parse' ? `${gitDir}\n${commonDir}\n` : '', stderr: '' }));
    const release = git.deferBackgroundReads();
    const monitor = new WorkingTreeWatcher(repo, git, changed, watch, true);
    monitors.push(monitor);
    const starting = monitor.start();
    try {
      await git.run(repo, ['log', '-1']);
    } finally {
      release();
    }
    await starting;
    expect(at(path.join(commonDir, 'refs'))).toBeDefined();
    at(path.join(commonDir, 'refs')).change('remotes/origin/master');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
  });

  it('uses recursive source notifications, coalesces bursts and ignores Git object and fetch noise', async () => {
    const { monitor, git } = fixture();
    await monitor.start();
    expect(monitor.recursive).toBe(true);
    expect(at(repo).recursive).toBe(true);
    expect(git.runBuffer).not.toHaveBeenCalled();
    at(repo).change('.git/objects/ab/blob');
    at(gitDir).change('FETCH_HEAD');
    at(gitDir).change('index.lock');
    await vi.advanceTimersByTimeAsync(1000);
    expect(changed).not.toHaveBeenCalled();
    for (let i = 0; i < 30; i++) at(repo).change('src/file.txt');
    await vi.advanceTimersByTimeAsync(149);
    expect(changed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(changed).toHaveBeenCalledExactlyOnceWith({});
    at(gitDir).change('index'); // Watches directory, so an atomic index replacement is detected too.
    at(path.join(commonDir, 'refs')).change('heads/feature/current');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(changed).toHaveBeenLastCalledWith({ refsChanged: true });
  });

  it('distinguishes public ref updates from temporary files and private fetch bookkeeping', async () => {
    const { monitor } = fixture();
    await monitor.start();
    const refs = at(path.join(commonDir, 'refs'));
    expect(refs.recursive).toBe(true);
    refs.change('remotes/origin/master.lock');
    refs.change('ogc/remote-tags/origin/v1');
    at(commonDir).change('packed-refs.lock');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).not.toHaveBeenCalled();
    for (const name of ['remotes\\origin\\master', 'remotes/origin/HEAD', 'tags/v1', 'heads/other', 'stash']) {
      refs.change(name);
      await vi.advanceTimersByTimeAsync(150);
      expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
      changed.mockClear();
    }
  });

  it('ignores directory mtime events from an unchanged fetch but observes an in-place ref file edit', async () => {
    const origin = directory(commonDir, 'refs', 'remotes', 'origin');
    const ref = path.join(origin, 'master');
    fs.writeFileSync(ref, 'a'.repeat(40) + '\n');
    const [directoryStat, fileStat] = await Promise.all([fs.promises.lstat(origin), fs.promises.lstat(ref)]);
    const { monitor } = fixture();
    await monitor.start();
    const refs = at(path.join(commonDir, 'refs'));
    const stat = vi.spyOn(fs.promises, 'lstat').mockResolvedValueOnce(directoryStat).mockResolvedValueOnce(fileStat);
    try {
      refs.change('remotes/origin/HEAD.lock');
      refs.change('remotes/origin', 'change');
      at(commonDir).change('refs', 'change');
      at(repo).change('.git', 'change');
      await vi.advanceTimersByTimeAsync(150);
      expect(changed).not.toHaveBeenCalled();
      expect(refs.close).not.toHaveBeenCalled();
      refs.change('remotes/origin/master', 'change');
      await vi.advanceTimersByTimeAsync(150);
      expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
    } finally {
      stat.mockRestore();
    }
  });

  it('observes nested remote branches and directories created later without recursive watch support', async () => {
    const origin = directory(commonDir, 'refs', 'remotes', 'origin');
    fs.writeFileSync(path.join(gitDir, 'HEAD'), 'a'.repeat(40) + '\n');
    const { monitor } = fixture(false, [], (target, options, listener) => {
      if (options.recursive) throw new Error('not supported');
      return watch(target, options, listener);
    });
    await monitor.start();
    at(origin).change('master');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
    const topic = directory(origin, 'topic');
    at(origin).change('topic');
    await vi.waitFor(() => expect(at(topic)).toBeDefined());
    await vi.advanceTimersByTimeAsync(150);
    changed.mockClear();
    at(topic).change('nested');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
  });

  it('recognizes a committed reftable transaction and ignores its intermediate files', async () => {
    const reftable = directory(commonDir, 'reftable');
    const { monitor } = fixture();
    await monitor.start();
    at(reftable).change('new.ref');
    at(reftable).change('tables.list.lock');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).not.toHaveBeenCalled();
    at(reftable).change('tables.list');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ refsChanged: true });
  });

  it('falls back to bounded tracked-directory watches when recursive watching is unsupported', async () => {
    const { monitor, git } = fixture(true, ['src/file.txt'], (target, options, listener) => {
      if (options.recursive) throw new Error('not supported');
      return watch(target, options, listener);
    });
    await monitor.start();
    expect(monitor.recursive).toBe(false);
    expect(git.runBuffer).toHaveBeenCalledExactlyOnceWith(repo, ['ls-files', '--cached', '-z'], expect.objectContaining({ requestedKind: 'background' }));
    expect(at(repo).recursive).toBe(false);
    at(path.join(repo, 'src')).change('file.txt');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({});
    at(gitDir).change('index');
    at(gitDir).change('index');
    await vi.advanceTimersByTimeAsync(750);
    expect(git.runBuffer).toHaveBeenCalledTimes(2);
  });

  it('bounds portable watches, excludes Git internals and rejects tracked paths outside the working tree', async () => {
    const files = Array.from({ length: 220 }, (_, index) => `d-${index}/file.txt`);
    files.forEach((file) => directory(repo, path.dirname(file)));
    const { monitor } = fixture(false, ['../outside/file', '.git/objects/blob', ...files]);
    await monitor.start();
    const source = watches.filter((entry) => entry.directory.startsWith(path.join(repo, 'd-')));
    expect(source.length).toBeGreaterThan(100);
    expect(source.length).toBeLessThanOrEqual(192);
    expect(watches.some((entry) => entry.directory === path.join(root, 'outside'))).toBe(false);
    expect(watches.some((entry) => entry.directory === path.join(gitDir, 'objects'))).toBe(false);
  });

  it('watches linked worktree index and shared branch refs without watching metadata as source files', async () => {
    commonDir = gitDir;
    gitDir = directory(commonDir, 'worktrees', 'linked');
    repo = directory(root, 'linked');
    fs.writeFileSync(path.join(repo, '.git'), 'gitdir: ' + gitDir);
    fs.writeFileSync(path.join(gitDir, 'HEAD'), 'ref: refs/heads/feature/current\n');
    const { monitor } = fixture();
    await monitor.start();
    expect(at(gitDir)).toBeDefined();
    expect(at(commonDir)).toBeDefined();
    expect(at(path.join(commonDir, 'refs')).recursive).toBe(true);
    expect(at(path.join(gitDir, 'refs'))).toBeUndefined();
    at(gitDir).change('index');
    at(commonDir).change('packed-refs');
    at(repo).change('.git');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ rescan: true, refsChanged: true });
  });

  it('resolves repository and Git directory aliases before attaching watches', async () => {
    const physicalRepo = repo;
    const physicalGitDir = gitDir;
    repo = path.join(root, 'repo-alias');
    fs.symlinkSync(physicalRepo, repo, process.platform === 'win32' ? 'junction' : 'dir');
    gitDir = commonDir = path.join(repo, '.git');
    const { monitor } = fixture();
    await monitor.start();
    expect(at(physicalRepo).recursive).toBe(true);
    expect(at(physicalGitDir)).toBeDefined();
    expect(at(path.join(physicalGitDir, 'refs')).recursive).toBe(true);
    expect(watches.some((entry) => entry.directory === repo || entry.directory === gitDir)).toBe(false);
    at(physicalRepo).change('src/file.txt');
    at(physicalGitDir).change('index');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({});
  });

  it('treats a bare repository as metadata only', async () => {
    repo = gitDir;
    const { monitor, git } = fixture();
    await monitor.start();
    expect(monitor.recursive).toBe(false);
    expect(git.runBuffer).not.toHaveBeenCalled();
    expect(watches.filter((entry) => entry.recursive).map((entry) => entry.directory)).toEqual([path.join(commonDir, 'refs')]);
    at(gitDir).change('HEAD');
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledWith({ refsChanged: true });
  });

  it('reports uncertain events and watch failures, and ignores all callbacks after disposal', async () => {
    const { monitor } = fixture();
    await monitor.start();
    at(repo).change(null);
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledExactlyOnceWith({ rescan: true });
    at(repo).events.emit('error', new Error('watch unavailable'));
    expect(monitor.recursive).toBe(false);
    await vi.advanceTimersByTimeAsync(150);
    expect(changed).toHaveBeenCalledTimes(2);
    monitor.dispose();
    for (const entry of watches) entry.change('file.txt');
    await vi.advanceTimersByTimeAsync(3000);
    expect(changed).toHaveBeenCalledTimes(2);
    expect(watches.every((entry) => entry.close.mock.calls.length === 1)).toBe(true);
  });

  it('does not attach late watches when initialization is cancelled', async () => {
    const { monitor, git } = fixture();
    let finish!: (value: string) => void;
    git.run.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const starting = monitor.start();
    monitor.dispose();
    finish(`${gitDir}\n${commonDir}`);
    await starting;
    expect(watches).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(changed).not.toHaveBeenCalled();
  });

  it('delivers real atomic replacements of an external tracking ref while local HEAD stays fixed', async () => {
    vi.useRealTimers();
    const ref = path.join(directory(commonDir, 'refs', 'remotes', 'origin'), 'master');
    const localHead = fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8');
    const git = { run: async () => `${gitDir}\n${commonDir}\n`, runBuffer: async () => Buffer.alloc(0) };
    const monitor = new WorkingTreeWatcher(repo, git, changed);
    monitors.push(monitor);
    await monitor.start();
    let revision = 0;
    await vi.waitFor(
      () => {
        fs.writeFileSync(ref + '.lock', (++revision).toString(16).padStart(40, '0') + '\n');
        fs.renameSync(ref + '.lock', ref);
        expect(changed).toHaveBeenCalledWith(expect.objectContaining({ refsChanged: true }));
      },
      { timeout: 5000, interval: 100 },
    );
    expect(fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8')).toBe(localHead);
  }, 10_000);

  it.each([
    ['the platform default', undefined, 0],
    ['the tracked-directory fallback', false, 0],
    ['delayed native notifications', undefined, 250],
  ] as const)(
    'observes real edits below a tracked directory using %s',
    async (_strategy, nativeRecursive, startupDelay) => {
      vi.useRealTimers();
      const file = path.join(repo, 'src', 'file.txt');
      fs.writeFileSync(file, 'initial\n');
      const nativeSourceChanged = vi.fn();
      let deliverAfter = startupDelay ? Infinity : 0;
      const createWatcher: WatchDirectory = (directory, options, listener) =>
        fs.watch(directory, options, (event, name) => {
          // Reproduce missed startup notifications even on a host that arms watches synchronously.
          if (performance.now() < deliverAfter) return;
          const gitPath = name
            ?.toString()
            .replace(/\\/g, '/')
            .split('/')
            .some((part) => part.toLowerCase() === '.git');
          if (directory === path.dirname(file) || (directory === repo && !gitPath)) nativeSourceChanged();
          listener(event, name);
        });
      const git = { run: async () => `${gitDir}\n${commonDir}\n`, runBuffer: async () => Buffer.from('src/file.txt\0') };
      const monitor = new WorkingTreeWatcher(repo, git as any, changed, createWatcher, nativeRecursive);
      monitors.push(monitor);
      await monitor.start();
      deliverAfter = performance.now() + startupDelay;
      let revision = 0;
      // macOS can return fs.watch before its FSEvents stream is active. Repeat
      // real edits until it delivers, as Node's own test/sequential/test-fs-watch.js does.
      await vi.waitFor(
        () => {
          fs.writeFileSync(file, `changed ${++revision}\n`);
          // A startup-error rescan alone must never make this native test pass.
          expect(nativeSourceChanged).toHaveBeenCalled();
          expect(changed).toHaveBeenCalled();
        },
        { timeout: 5000, interval: 100 },
      );
    },
    10_000,
  );
});
