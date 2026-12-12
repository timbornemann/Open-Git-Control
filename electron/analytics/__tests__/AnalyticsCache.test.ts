import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixture, cleanupAnalyticsFixtures } from './analyticsFixture';
import { AnalyticsCache } from '../AnalyticsCache';
import { DEFAULT_ANALYTICS_FILTERS } from '../../../src/shared/ipc/repositoryAnalytics';
import { RepositoryAnalyticsService } from '../RepositoryAnalyticsService';
import { inventoryStorage } from '../../main-process/storageCatalogue';
import { recognizedCache } from '../../main-process/storageCachePolicy';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir() } }));
afterEach(async () => {
  vi.restoreAllMocks();
  await cleanupAnalyticsFixtures();
});
describe('analytics cache recovery and source validity', () => {
  it('replaces older snapshots containing non-string language names before sending them to the UI', async () => {
    const f = await fixture(false);
    f.write('file.__proto__', 'one\n');
    await f.git('add', '.');
    await f.git('commit', '-m', 'Unusual extension');
    const saved = await f.refresh();
    const file = AnalyticsCache.snapshotPath(f.cache, f.repo);
    fs.writeFileSync(file, JSON.stringify({ ...saved, project: { ...saved.project, languages: [{ language: {}, files: 1, lines: 1 }] } }));
    const restored = new RepositoryAnalyticsService(f.engine, f.cache);
    const request = { repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS };
    expect(await restored.snapshot(request)).toBeNull();
    await f.lifecycle.track(restored.refresh(request, f.lifecycle.signal, () => {}));
    expect((await AnalyticsCache.readSnapshot(f.cache, f.repo))?.project.languages).toEqual([{ language: '.__proto__', files: 1, lines: 1 }]);
  }, 90000);
  it('restores each filter after restart and keeps completed sections when a later refresh is interrupted', async () => {
    const f = await fixture();
    const original = await f.refresh();
    const filters = { ...DEFAULT_ANALYTICS_FILTERS, path: 'a.ts' };
    const filtered = await f.refresh(filters);
    const restored = new RepositoryAnalyticsService(f.engine, f.cache);
    const read = (filters = DEFAULT_ANALYTICS_FILTERS) => restored.snapshot({ repoPath: f.repo, filters });
    expect(await read()).toMatchObject({ id: original.id, sections: original.sections });
    const reordered = Object.fromEntries(Object.entries(filters).reverse()) as typeof filters;
    expect(await read(reordered)).toMatchObject({ id: filtered.id });
    await new AnalyticsCache(f.cache, f.repo, 'interrupted').saveSnapshot(f.cache, {
      ...original,
      id: 'later-run',
      savedAt: original.savedAt + 1,
      complete: false,
      sections: ['history', 'comparison'],
    });
    expect(await read()).toMatchObject({ id: original.id, sections: original.sections });
  }, 90000);
  it('restores legacy reports for the same repository and leaves files with mismatched ownership untouched', async () => {
    const f = await fixture();
    const saved = await f.refresh();
    const root = path.join(f.root, 'profile');
    const cacheRoot = path.join(root, 'repository-analytics');
    const file = AnalyticsCache.snapshotPath(cacheRoot, f.repo);
    const legacy = path.join(path.dirname(file), 'snapshot.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const alternateSpelling = process.platform === 'win32' ? f.repo.toUpperCase().replaceAll('\\', '/') : f.repo + '/.';
    expect(f.service.details({ repoPath: alternateSpelling, snapshotId: saved.id, kind: 'commits', offset: 0, limit: 50 }).total).toBe(saved.totals.commits);
    fs.writeFileSync(legacy, JSON.stringify({ ...saved, repoPath: alternateSpelling }));
    const otherFilters = { ...saved.filters, path: 'a.ts' };
    expect(await AnalyticsCache.readSnapshot(cacheRoot, f.repo, otherFilters)).toBeNull();
    const cache = new AnalyticsCache(cacheRoot, f.repo, 'test');
    await cache.saveSnapshot(cacheRoot, { ...saved, complete: false, sections: ['history'] });
    expect(fs.existsSync(file)).toBe(false);
    expect(await AnalyticsCache.readSnapshot(cacheRoot, f.repo)).toMatchObject({ repoPath: f.repo, id: saved.id, complete: true });
    const alias = path.join(f.root, 'repo-alias');
    fs.symlinkSync(f.repo, alias, process.platform === 'win32' ? 'junction' : 'dir');
    await cache.saveSnapshot(cacheRoot, { ...saved, repoPath: alias, id: 'saved-via-alias' });
    const wrongFile = AnalyticsCache.snapshotPath(cacheRoot, f.repo, otherFilters);
    fs.copyFileSync(file, wrongFile);
    const entries = (await inventoryStorage(root, [])).filter((entry) => entry.category === 'analytics');
    expect(entries.map((entry) => entry.file).sort()).toEqual([legacy, file, wrongFile].sort());
    for (const entry of entries) expect(await recognizedCache(root, entry)).toBe(entry.file !== wrongFile);
    expect(await AnalyticsCache.readSnapshot(cacheRoot, f.repo)).toMatchObject({ repoPath: f.repo, id: 'saved-via-alias' });
    await cache.saveSnapshot(cacheRoot, { ...saved, filters: otherFilters });
    expect(JSON.parse(fs.readFileSync(wrongFile, 'utf8')).filters).toEqual(saved.filters);
    const foreign = path.join(f.root, 'other-repo');
    fs.mkdirSync(foreign);
    fs.writeFileSync(file, JSON.stringify({ ...saved, repoPath: foreign }));
    expect(
      await recognizedCache(
        root,
        entries.find((entry) => entry.file === file)!,
      ),
    ).toBe(false);
    expect(await AnalyticsCache.readSnapshot(cacheRoot, f.repo)).toMatchObject({ id: saved.id });
  }, 90000);
  it('continues full calculations with a saturated cache and does not persist additional results', async () => {
    const f = await fixture();
    fs.mkdirSync(f.cache, { recursive: true });
    const full = path.join(f.cache, 'unknown-preserved-data');
    const fd = fs.openSync(full, 'w');
    fs.ftruncateSync(fd, 512 * 1024 ** 2);
    fs.closeSync(fd);
    const first = await f.refresh();
    expect(first.complete).toBe(true);
    expect(first.totals.commits).toBe(3);
    expect(first.project.lines).toBe(10);
    expect(fs.existsSync(AnalyticsCache.snapshotPath(f.cache, f.repo))).toBe(false);
    expect(await f.service.snapshot({ repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS })).toMatchObject({ id: first.id, complete: true });
    const second = await f.refresh();
    expect(second.totals).toEqual(first.totals);
    expect(fs.statSync(full).size).toBe(512 * 1024 ** 2);
  }, 90000);
  it('does not publish an aborted report as complete and resumes captured records after an interrupted append', async () => {
    const f = await fixture();
    const controller = new AbortController();
    const compact = AnalyticsCache.prototype.compact;
    let historyOnDisk = false;
    vi.spyOn(AnalyticsCache.prototype, 'compact').mockImplementationOnce(async function (this: AnalyticsCache) {
      historyOnDisk = (await AnalyticsCache.readSnapshot(f.cache, f.repo))?.sections.includes('history') ?? false;
      return compact.call(this);
    });
    await expect(
      f.lifecycle.track(
        f.service.refresh({ repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS }, controller.signal, (event) => {
          if (event.snapshot) controller.abort();
        }),
      ),
    ).rejects.toThrow();
    expect(historyOnDisk).toBe(true);
    expect((await f.service.snapshot({ repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS }))?.complete).toBe(false);
    const container = path.dirname(AnalyticsCache.snapshotPath(f.cache, f.repo));
    const directory = fs.readdirSync(container).find((entry) => fs.statSync(path.join(container, entry)).isDirectory())!;
    const records = path.join(container, directory, 'records.jsonl');
    fs.appendFileSync(records, '{"type":"commit","value":');
    const spy = vi.spyOn(f.engine, 'streamReadAtPath');
    const restored = new RepositoryAnalyticsService(f.engine, f.cache);
    const value = await f.lifecycle.track(restored.refresh({ repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS }, f.lifecycle.signal, () => {}));
    expect(value.complete).toBe(true);
    expect(value.totals.commits).toBe(3);
    expect(value.project.blamedLines).toBe(10);
    expect(spy.mock.calls.some((call) => call[1].includes('log'))).toBe(false);
    expect(fs.readFileSync(records, 'utf8')).not.toContain('one\\ntwo\\nthree');
    fs.writeFileSync(AnalyticsCache.snapshotPath(f.cache, f.repo), '{invalid snapshot');
    expect(await restored.snapshot({ repoPath: f.repo, filters: DEFAULT_ANALYTICS_FILTERS })).toMatchObject({ id: value.id });
    expect(await AnalyticsCache.readSnapshot(f.cache, f.repo)).toBeNull();
    expect((await f.refresh()).complete).toBe(true);
  }, 90000);
  it('reaggregates changed ignore rules without re-reading historical diffs', async () => {
    const f = await fixture();
    await f.refresh();
    f.write('.gitignore', 'vendor/*\n!vendor/keep.txt\na.ts\n');
    await f.git('add', '.gitignore');
    await f.git('commit', '-m', 'Ignore tracked file for analytics');
    const spy = vi.spyOn(f.engine, 'streamReadAtPath');
    const value = await f.refresh();
    expect(value.totals.commits).toBe(4);
    expect(value.project.excludedFiles).toBe(2);
    expect(value.hotspots.some((row) => row.path === 'a.ts')).toBe(false);
    expect(
      spy.mock.calls
        .filter((call) => call[1].includes('log'))[0][4]!
        .toString()
        .trim()
        .split('\n'),
    ).toHaveLength(1);
    expect(value.hotspots.find((row) => row.path === 'b.ts')?.changes).toBe(3);
  }, 90000);
  it('recalculates changes and ownership when a shallow clone gains history without moving HEAD', async () => {
    const f = await fixture();
    const clone = path.join(f.root, 'deepening');
    const url = (await import('node:url')).pathToFileURL(f.repo).href;
    await f.git('clone', '--depth=1', '--no-tags', url, clone);
    f.engine.setRepoPath(clone);
    const service = new RepositoryAnalyticsService(f.engine, f.cache);
    const refresh = () => f.lifecycle.track(service.refresh({ repoPath: clone, filters: DEFAULT_ANALYTICS_FILTERS }, f.lifecycle.signal, () => {}));
    const initial = await refresh();
    expect(initial.project.ownership).toHaveLength(1);

    await f.lifecycle.git(clone, 'fetch', '--deepen=1', 'origin');
    const deeper = await refresh();
    expect(deeper.head).toBe(initial.head);
    expect(deeper.totals.commits).toBe(2);
    expect(deeper.hotspots.find((row) => row.path === 'a.ts')).toMatchObject({ changes: 2, additions: 4 });
    expect(deeper.project.ownership).toHaveLength(2);
    expect(deeper.id).not.toBe(initial.id);

    await f.lifecycle.git(clone, 'fetch', '--unshallow', 'origin');
    const full = await refresh();
    expect(full.complete).toBe(true);
    expect(full.hotspots.find((row) => row.path === 'a.ts')).toMatchObject({ changes: 3, additions: 4 });
    expect(full.project.ownership.find((person) => person.name === 'Bob')?.lines).toBe(2);
  }, 90000);
  it('explains shallow clones and never lazily fetches missing history or project objects', async () => {
    const f = await fixture();
    const clone = path.join(f.root, 'shallow');
    const url = (await import('node:url')).pathToFileURL(f.repo).href;
    await f.git('clone', '--depth=1', '--no-tags', url, clone);
    f.engine.setRepoPath(clone);
    const service = new RepositoryAnalyticsService(f.engine, f.cache);
    const spy = vi.spyOn(f.engine, 'streamReadAtPath');
    const value = await f.lifecycle.track(service.refresh({ repoPath: clone, filters: DEFAULT_ANALYTICS_FILTERS }, f.lifecycle.signal, () => {}));
    expect(value.totals.commits).toBe(1);
    expect(value.complete).toBe(false);
    expect(value.warnings[0]).toContain('Shallow');
    expect(spy.mock.calls.every((call) => call[5]?.GIT_NO_LAZY_FETCH === '1' && call[5]?.GIT_ALLOW_PROTOCOL === '')).toBe(true);
    expect(spy.mock.calls.some((call) => call[1].includes('fetch'))).toBe(false);
    const blob = (await f.lifecycle.git(clone, 'rev-parse', 'HEAD:a.ts')).trim();
    const objectPath = path.join(clone, '.git', 'objects', blob.slice(0, 2), blob.slice(2));
    if (fs.existsSync(objectPath)) {
      fs.unlinkSync(objectPath);
      await expect(
        f.lifecycle.track(service.refresh({ repoPath: clone, filters: { ...DEFAULT_ANALYTICS_FILTERS, path: 'a.ts' } }, f.lifecycle.signal, () => {})),
      ).rejects.toThrow(/missing|read|bad object|unable/i);
    }
  }, 90000);
});
