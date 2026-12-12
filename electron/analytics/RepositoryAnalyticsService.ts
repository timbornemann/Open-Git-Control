import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { GitService } from '../GitService';
import { analyticsFilterKey, coversAnalyticsSections } from '../../src/shared/ipc/repositoryAnalytics';
import type {
  AnalyticsRequest,
  AnalyticsProgress,
  RepositoryAnalyticsSnapshot,
  AnalyticsDetailRequest,
  AnalyticsDetails,
  AnalyticsCommit,
} from '../../src/shared/ipc/repositoryAnalytics';
import { AnalyticsGit } from './AnalyticsGit';
import { AnalyticsCache, digest } from './AnalyticsCache';
import { AnalyticsRules } from './AnalyticsRules';
import { captureAnalyticsRefs, resolveAnalyticsRevision, resolveAnalyticsComparisonBase, validateAnalyticsFilters } from './AnalyticsRefs';
import { aggregateAnalytics, dateMatches, pathMatches, eligibleChanges } from './AnalyticsAggregation';
import { analyzeProject, emptyProject } from './AnalyticsProject';
import { classifySmallHistoricalBlobs } from './AnalyticsBlobs';
import { readComparison, buildComparison } from './AnalyticsComparison';
import type { CommitRecord } from './AnalyticsTypes';
import { leaseStorage, recordCacheUse } from '../main-process/managedStorage';
import { repositoryPathKey } from '../main-process/activeRepositoryAuthorization';

type FullReport = {
  snapshot: RepositoryAnalyticsSnapshot;
  commits: (AnalyticsCommit & { paths: string[] })[];
  all: Awaited<ReturnType<typeof aggregateAnalytics>>;
  comparisonPaths: RepositoryAnalyticsSnapshot['hotspots'];
};
const reportKey = (repoPath: string, snapshotId: string) => JSON.stringify([repositoryPathKey(repoPath), snapshotId]);
const MAX_REPORTS = 8;
export class RepositoryAnalyticsService {
  private reports = new Map<string, FullReport>();
  constructor(
    private readonly gitService: GitService,
    private readonly cacheRoot: string,
  ) {}
  async snapshot(request: AnalyticsRequest): Promise<RepositoryAnalyticsSnapshot | null> {
    const filters = validateAnalyticsFilters(request.filters);
    const filterKey = analyticsFilterKey(filters);
    const repoKey = repositoryPathKey(request.repoPath);
    let best = await AnalyticsCache.readSnapshot(this.cacheRoot, request.repoPath, filters);
    // A full cache or an unreadable file can leave a completed report available only in memory.
    for (const { snapshot } of this.reports.values()) {
      if (!snapshot.complete || repositoryPathKey(snapshot.repoPath) !== repoKey || analyticsFilterKey(snapshot.filters) !== filterKey) continue;
      if (!best || !coversAnalyticsSections(best, snapshot) || snapshot.savedAt > best.savedAt) best = snapshot;
    }
    return best && best.repoPath !== request.repoPath ? { ...best, repoPath: request.repoPath } : best;
  }
  async refresh(request: AnalyticsRequest, signal: AbortSignal, onProgress: (event: AnalyticsProgress) => void): Promise<RepositoryAnalyticsSnapshot> {
    const release = leaseStorage(this.cacheRoot);
    try {
      return await this.calculate(request, signal, onProgress);
    } finally {
      release();
    }
  }
  invalidateCache(): void {
    this.reports.clear();
  }
  private async calculate(
    request: AnalyticsRequest,
    signal: AbortSignal,
    onProgress: (event: AnalyticsProgress) => void,
  ): Promise<RepositoryAnalyticsSnapshot> {
    const filters = validateAnalyticsFilters(request.filters);
    const initial = new AnalyticsGit(this.gitService, request.repoPath, signal);
    const captured = await captureAnalyticsRefs(initial);
    const revision = resolveAnalyticsRevision(filters.revision, captured);
    const git = new AnalyticsGit(this.gitService, request.repoPath, signal, revision);
    const tree = revision ? await git.tree(revision) : [];
    const context = await git.signature(tree);
    const id = digest(JSON.stringify([captured, filters, context]));
    const key = reportKey(request.repoPath, id);
    const shallow = (await git.text(['rev-parse', '--is-shallow-repository'])).trim() === 'true';
    const existing = this.reuseReport(request, key, shallow, signal, onProgress);
    if (existing) return existing;
    const cache = await AnalyticsCache.create(this.cacheRoot, request.repoPath, context);
    await cache.load(signal);
    cache.data.snapshot = await AnalyticsCache.readSnapshot(this.cacheRoot, request.repoPath, filters);
    const rules = new AnalyticsRules(git, tree);
    const emit = (phase: AnalyticsProgress['phase'], completed: number, total: number, snapshot?: RepositoryAnalyticsSnapshot) =>
      onProgress({ repoPath: request.repoPath, requestId: request.readRequest?.requestId ?? '', phase, completed, total, ...(snapshot ? { snapshot } : {}) });
    let partial: RepositoryAnalyticsSnapshot | undefined;
    try {
      const roots =
        filters.scope === 'all'
          ? [...new Set([...captured.refs.map((ref) => ref.oid), captured.head].filter(Boolean))]
          : [resolveAnalyticsRevision(filters.scope, captured)].filter(Boolean);
      const selected = await git.membership(roots);
      const headMembers = await git.membership(captured.head ? [captured.head] : []);
      const reachable = new Map(headMembers.map((oid, index) => [oid, index]));
      const versionTags = captured.tags.filter((tag) => tag.version && reachable.has(tag.oid));
      versionTags.sort((a, b) => b.date - a.date || reachable.get(a.oid)! - reachable.get(b.oid)! || a.name.localeCompare(b.name));
      const from = filters.compareFrom || versionTags[0]?.name || '';
      const to = filters.compareTo || 'HEAD';
      const fromOid = resolveAnalyticsComparisonBase(filters.compareFrom, captured, versionTags[0]);
      const toOid = captured.head || filters.compareTo !== 'HEAD' ? resolveAnalyticsRevision(to, captured) : '';
      const comparisonHashes = fromOid && toOid ? await git.membership([toOid, `^${fromOid}`]) : [];
      const revisionMembers = revision === captured.head ? headMembers : await git.membership(revision ? [revision] : []);
      const needed = [...new Set([...selected, ...revisionMembers, ...comparisonHashes])];
      const missing = needed.filter((hash) => !cache.data.commits.has(hash));
      let processed = 0;
      emit('history', 0, missing.length);
      await git.commits(
        missing,
        (record) => {
          cache.put('commit', record);
          emit('history', ++processed, missing.length);
        },
        () => cache.settleWrites(),
      );
      if (needed.some((hash) => !cache.data.commits.has(hash)))
        throw new NativeMessageError('backend.repositoryAnalytics.localGitHistoryCouldNotCompletelyRead');
      await classifySmallHistoricalBlobs(git, cache, needed);
      const comparisonRecord = fromOid && toOid ? await readComparison(git, fromOid, toOid) : null;
      const allPaths = [
        ...tree.map((entry) => entry.path),
        ...needed.flatMap((hash) => cache.data.commits.get(hash)!.changes.map((change) => change.path)),
        ...(comparisonRecord?.changes.map((change) => change.path) ?? []),
      ];
      await rules.prepare(
        allPaths,
        needed.map((hash) => cache.data.commits.get(hash)!.author),
      );
      const records = selected.map((hash) => cache.data.commits.get(hash)!);
      const all = await aggregateAnalytics(records, rules, filters, cache.data.blobs, signal);
      const warningKeys: string[] = [];
      const warnings: string[] = [];
      const addWarning = (key: string) => {
        warningKeys.push(key);
        warnings.push(nativeMessage(key));
      };
      if (shallow) addWarning('backend.repositoryAnalytics.shallowRepositoryOnlyLocallyAvailableHistoryIncluded');
      const comparison = comparisonRecord
        ? await buildComparison(git, cache, rules, comparisonRecord, comparisonHashes, from, to, fromOid, toOid, filters.path)
        : null;
      const snapshot: RepositoryAnalyticsSnapshot = {
        ...all,
        id,
        repoPath: request.repoPath,
        savedAt: Date.now(),
        complete: false,
        filters,
        ...captured,
        authors: [
          ...new Map(
            records.map((record) => {
              const author = rules.author(record.author);
              return [author.id, author] as const;
            }),
          ).values(),
        ],
        hotspots: all.hotspots.slice(0, 100),
        directories: all.directories.slice(0, 100),
        coupling: all.coupling.slice(0, 100),
        couplingVersion: digest(JSON.stringify(all.coupling)),
        project: emptyProject(revision),
        comparison: comparison ? { ...comparison, paths: comparison.paths.slice(0, 100) } : null,
        warnings,
        warningKeys,
        sections: ['history', 'comparison'],
      };
      const report: FullReport = { snapshot, all, commits: this.commitRows(records, rules, filters, cache), comparisonPaths: comparison?.paths ?? [] };
      this.rememberReport(key, report);
      partial = snapshot;
      emit('aggregation', selected.length, selected.length, snapshot);
      if (revision) {
        snapshot.project = await analyzeProject(git, cache, rules, tree, revision, revisionMembers, filters.path, emit, (project) => {
          snapshot.project = project;
          snapshot.sections.push('project');
          emit('project', project.files, project.files, snapshot);
        });
      } else snapshot.sections.push('project');
      snapshot.sections.push('blame');
      if (context !== (await git.signature(tree))) {
        await cache.discardRecords();
        partial = undefined;
        throw new NativeMessageError('backend.repositoryAnalytics.repositoryAttributesChangedDuringAnalysisRefreshCaptureCurrent');
      }
      snapshot.complete = warnings.length === 0 && snapshot.project.unblamedFiles === 0;
      if (snapshot.project.unblamedFiles) addWarning('output.repositoryAnalytics.someTextFilesCouldNotFullyAttributedBlame');
      snapshot.savedAt = Date.now();
      for (const person of snapshot.contributors) person.lines = snapshot.project.ownership.find((author) => author.id === person.id)?.lines ?? 0;
      snapshot.authors = [
        ...new Map(
          [...snapshot.authors, ...snapshot.project.ownership.map(({ lines: _lines, ...author }) => author)].map((author) => [author.id, author]),
        ).values(),
      ];
      await cache.saveSnapshot(this.cacheRoot, snapshot);
      partial = undefined;
      return snapshot;
    } finally {
      // Leaving the view should make the interrupted preview readable before record compaction.
      if (partial) await cache.saveSnapshot(this.cacheRoot, partial);
      await cache.compact();
      await rules.dispose();
    }
  }
  private rememberReport(key: string, report: FullReport) {
    this.reports.delete(key);
    this.reports.set(key, report);
    while (this.reports.size > MAX_REPORTS) this.reports.delete(this.reports.keys().next().value!);
  }
  private reuseReport(request: AnalyticsRequest, key: string, shallow: boolean, signal: AbortSignal, onProgress: (event: AnalyticsProgress) => void) {
    const existing = this.reports.get(key);
    if (shallow || !existing?.snapshot.complete) return;
    recordCacheUse(AnalyticsCache.snapshotPath(this.cacheRoot, request.repoPath, request.filters));
    signal.throwIfAborted();
    this.rememberReport(key, existing);
    onProgress({
      repoPath: request.repoPath,
      requestId: request.readRequest?.requestId ?? '',
      phase: 'aggregation',
      completed: existing.snapshot.filteredCommits,
      total: existing.snapshot.filteredCommits,
      snapshot: existing.snapshot,
    });
    return existing.snapshot;
  }
  private commitRows(records: CommitRecord[], rules: AnalyticsRules, filters: AnalyticsRequest['filters'], cache: AnalyticsCache) {
    return records
      .filter(
        (record) =>
          dateMatches(record.date, filters.since, filters.until) &&
          (!filters.author || rules.author(record.author).id === filters.author) &&
          (!filters.path || eligibleChanges(record, rules, filters.path, cache.data.blobs).length),
      )
      .map((record) => {
        const changes = eligibleChanges(record, rules, filters.path, cache.data.blobs);
        return {
          hash: record.hash,
          parents: record.parents,
          author: rules.author(record.author),
          date: record.date,
          subject: record.subject,
          files: changes.length,
          additions: changes.reduce((sum, change) => sum + change.additions, 0),
          deletions: changes.reduce((sum, change) => sum + change.deletions, 0),
          paths: changes.map((change) => change.path),
        };
      })
      .sort((a, b) => b.date - a.date);
  }
  details(request: AnalyticsDetailRequest): AnalyticsDetails {
    const report = this.reports.get(reportKey(request.repoPath, request.snapshotId));
    if (!report) throw new NativeMessageError('backend.repositoryAnalytics.analyticsSnapshotNoLongerActiveRefreshDashboard');
    let rows: AnalyticsDetails['items'];
    switch (request.kind) {
      case 'commits':
        rows = report.commits
          .filter(
            (commit) =>
              (!request.path || commit.paths.some((path) => pathMatches(path, request.path!))) &&
              (!request.author || commit.author.id === request.author) &&
              dateMatches(commit.date, request.since ?? '', request.until ?? ''),
          )
          .map(({ paths: _paths, ...commit }) => commit);
        break;
      case 'hotspots':
        rows = report.all.hotspots;
        break;
      case 'directories':
        rows = report.all.directories;
        break;
      case 'coupling':
        rows = report.all.coupling;
        break;
      case 'comparison':
        rows = report.comparisonPaths;
        break;
      default:
        throw new NativeMessageError('backend.repositoryAnalytics.invalidAnalyticsDetailKind');
    }
    const offset = Number.isFinite(request.offset) ? Math.max(0, Math.floor(request.offset)) : 0;
    const limit = Number.isFinite(request.limit) ? Math.max(1, Math.min(200, Math.floor(request.limit))) : 100;
    return { items: rows.slice(offset, offset + limit), total: rows.length, offset };
  }
}
