import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'node:crypto';
import type {
  BranchCleanupCandidate,
  BranchCleanupInspection,
  BranchCleanupOutcome,
  BranchCleanupResult,
  ExecuteBranchCleanupRequest,
  InspectBranchCleanupRequest,
} from '../../src/shared/ipc/branchCleanup';
import type { GitRunner } from './GitRunner';
import type { BranchCleanupPreferencesStore } from './BranchCleanupPreferences';
import { cleanupNameProtection } from '../../src/shared/git/branchCleanupProtection';
import { resolveCleanupSelection } from '../../src/shared/git/branchCleanupSelection';
import { serverCleanupBatches, type BranchCleanupRemotes } from './BranchCleanupRemotes';
import { analyzeBranchCleanup } from './branchCleanupAnalysis';
import { readCleanupLocal } from './branchCleanupLocal';
import { cleanupDeletedBranchConfiguration, deleteCleanupLocal, pruneCleanupTracking } from './branchCleanupDeletion';
import {
  CLEANUP_ID,
  cleanupDigest,
  cleanupError,
  cleanupLocalLinks,
  cleanupMetadataKnown,
  cleanupOpenRequests,
  type CleanupAnalysis,
  type CleanupContext,
  type CleanupLocalState,
  type CleanupRemoteState,
} from './branchCleanupModel';
import { physicalPathKey } from './RepositoryCommonDirectory';
import { redactGitSensitiveText } from './GitErrorFormatter';

type Plan = { inspection: BranchCleanupInspection; analysis: CleanupAnalysis; ownerId: number; generation: number; preferencesVersion: string; used: boolean };
type Outcomes = Map<string, BranchCleanupOutcome>;

function failure(error: unknown, context: CleanupContext): Pick<BranchCleanupOutcome, 'status' | 'message'> {
  const message = cleanupError(error);
  return {
    status: ['changed', 'server-not-deleted'].includes(message) || context.signal.aborted ? 'skipped' : 'failed',
    message: redactGitSensitiveText(context.signal.aborted ? 'cancelled' : message),
  };
}

type Dependencies = {
  git: GitRunner;
  remotes: BranchCleanupRemotes;
  preferences: BranchCleanupPreferencesStore;
  now?: () => number;
  taskBranches?: (repo: string) => Promise<Array<{ branch: string; title: string }>>;
};

export class BranchCleanupService {
  private readonly plans = new Map<string, Plan>();
  private readonly now: () => number;

  constructor(private readonly deps: Dependencies) {
    this.now = deps.now ?? Date.now;
  }

  private reader(context: CleanupContext) {
    return {
      run: (repo: string, args: string[]) => {
        context.ensureActive();
        return this.deps.git.run(repo, args, { signal: context.signal, envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } });
      },
    };
  }

  private prunePlans(ownerId: number) {
    for (const [id, plan] of this.plans) if (plan.inspection.expiresAt <= this.now() || plan.ownerId === ownerId) this.plans.delete(id);
    while (this.plans.size >= 32) this.plans.delete(this.plans.keys().next().value!);
  }

  async inspect(request: InspectBranchCleanupRequest, context: CleanupContext): Promise<BranchCleanupInspection> {
    const overrides = request.targetOverrides ?? {};
    if (
      !overrides ||
      typeof overrides !== 'object' ||
      Array.isArray(overrides) ||
      Object.keys(overrides).length > 65 ||
      Object.entries(overrides).some(([key, value]) => !CLEANUP_ID.test(key) || typeof value !== 'string' || !CLEANUP_ID.test(value))
    )
      throw new NativeMessageError('backend.branchCleanup.invalidComparisonTargets');
    this.prunePlans(context.ownerId);
    context.progress('checking');
    const configuration = await this.deps.remotes.configuration(request.repoPath);
    const preferences = this.deps.preferences.read(request.repoPath);
    const remotes = await this.deps.remotes.readAll(request.repoPath, configuration.endpoints, context);
    const local = await readCleanupLocal(this.reader(context), request.repoPath);
    const analysis = await analyzeBranchCleanup(
      this.reader(context),
      request.repoPath,
      {
        local,
        remotes,
        preferences: configuration.preferences,
        patterns: preferences.protectedPatterns,
        overrides,
        fingerprint: configuration.fingerprint,
        now: this.now(),
      },
      context,
    );
    const checked = await this.deps.remotes.configuration(request.repoPath);
    const taskBranches = (await this.deps.taskBranches?.(request.repoPath)) || [];
    for (const candidate of analysis.candidates) {
      const assigned = taskBranches.find(
        (entry) =>
          entry.branch === candidate.name ||
          candidate.linkedLocalIds.some((id) => analysis.candidates.some((local) => local.id === id && local.name === entry.branch)),
      );
      if (assigned) {
        candidate.blocks.push({ code: 'planner-work', detail: assigned.title });
        candidate.selectedByDefault = false;
      }
    }
    const current = await readCleanupLocal(this.reader(context), request.repoPath);
    context.ensureActive();
    if (
      checked.fingerprint !== configuration.fingerprint ||
      cleanupDigest(this.deps.preferences.read(request.repoPath)) !== cleanupDigest(preferences) ||
      cleanupDigest(current.branches) !== cleanupDigest(local.branches) ||
      current.worktreeVersion !== local.worktreeVersion ||
      current.operation !== local.operation
    )
      throw new NativeMessageError('backend.branchCleanup.repositoryStateChangedDuringInspectionInspectAgain');
    const createdAt = this.now();
    const inspection: BranchCleanupInspection = {
      id: randomUUID(),
      repoPath: request.repoPath,
      createdAt,
      expiresAt: createdAt + 15 * 60_000,
      targets: analysis.targets.map(({ id, name, oid, comparisonId }) => ({ id, name, oid, comparisonId })),
      comparisons: analysis.comparisons,
      candidates: analysis.candidates,
      warnings: analysis.warnings.map(redactGitSensitiveText),
      protectedPatterns: preferences.protectedPatterns,
    };
    this.plans.set(inspection.id, {
      inspection,
      analysis,
      ownerId: context.ownerId,
      generation: context.generation,
      preferencesVersion: cleanupDigest(preferences),
      used: false,
    });
    return inspection;
  }

  private validatePlan(request: ExecuteBranchCleanupRequest, context: CleanupContext) {
    const plan = this.plans.get(request.planId);
    if (
      !plan ||
      plan.used ||
      plan.ownerId !== context.ownerId ||
      plan.generation !== context.generation ||
      plan.inspection.expiresAt <= this.now() ||
      physicalPathKey(plan.inspection.repoPath) !== physicalPathKey(request.repoPath)
    )
      throw new Error('expired');
    const selection = resolveCleanupSelection(plan.analysis.candidates, request);
    if ('error' in selection) throw new NativeMessageError(selection.error);
    return { plan, selected: selection.selected };
  }

  private validatePreferences(plan: Plan, repo: string) {
    const preferences = this.deps.preferences.read(repo);
    if (cleanupDigest(preferences) !== plan.preferencesVersion) throw new Error('changed');
    return preferences.protectedPatterns;
  }
  private validateTask(candidate: BranchCleanupCandidate, plan: Plan, tasks: Array<{ branch: string }>) {
    if (
      tasks.some(
        (entry) =>
          entry.branch === candidate.name ||
          candidate.linkedLocalIds.some((id) => plan.analysis.candidates.some((local) => local.id === id && local.name === entry.branch)),
      )
    )
      throw new Error('changed');
  }

  private async refreshForTarget(plan: Plan, candidate: BranchCleanupCandidate, repo: string, context: CleanupContext) {
    this.validatePreferences(plan, repo);
    const configuration = await this.deps.remotes.configuration(repo);
    if (configuration.fingerprint !== plan.analysis.fingerprint) throw new Error('changed');
    const target = plan.analysis.targets.find((entry) => entry.id === candidate.targetId);
    if (!target) throw new Error('changed');
    const remotes: CleanupRemoteState[] = [];
    const branch = plan.analysis.local.branches.find((entry) => entry.name === candidate.name);
    for (const previous of plan.analysis.remotes) {
      const relevant =
        previous.endpoint.id === candidate.comparisonId ||
        previous.endpoint.id === target.endpointId ||
        (candidate.kind === 'local' &&
          (previous.heads.has(candidate.name) ||
            previous.endpoint.remoteName === branch?.remote ||
            Boolean(configuration.preferences.pushBranches?.[candidate.name]?.[previous.endpoint.remoteName])));
      if (relevant) remotes.push(await this.deps.remotes.read(repo, previous.endpoint, context, false));
    }
    if (target.endpointId) {
      const remote = remotes.find((entry) => entry.endpoint.id === target.endpointId);
      if (!remote?.complete || remote.heads.get(target.branch) !== target.oid) throw new Error('changed');
    }
    // Worktrees, account bindings and in-progress operations may change while waiting for the server.
    const local = await readCleanupLocal(this.reader(context), repo);
    const tasks = (await this.deps.taskBranches?.(repo)) ?? [];
    if (
      local.config !== plan.analysis.local.config ||
      this.deps.remotes.fingerprint(repo, local.config) !== plan.analysis.fingerprint ||
      physicalPathKey(local.commonDir) !== physicalPathKey(plan.analysis.local.commonDir) ||
      local.worktreeVersion !== plan.analysis.local.worktreeVersion ||
      local.operation ||
      local.incomplete
    )
      throw new Error('changed');
    if (target.localRef && local.branches.find((branch) => branch.ref === target.localRef)?.oid !== target.oid) throw new Error('changed');
    const patterns = this.validatePreferences(plan, repo);
    context.ensureActive();
    return { local, target, remotes, preferences: configuration.preferences, tasks, patterns };
  }

  private validateLocal(
    candidate: BranchCleanupCandidate,
    local: CleanupLocalState,
    remotes: CleanupRemoteState[],
    pushMappings: Record<string, Record<string, string>>,
  ) {
    const branch = local.branches.find((entry) => entry.name === candidate.name);
    if (branch?.oid !== candidate.oid || local.current === candidate.name || local.worktrees.some((worktree) => worktree.branch === candidate.name))
      throw new Error('changed');
    for (const remote of remotes) {
      const names = [
        candidate.name,
        ...(branch.remote === remote.endpoint.remoteName ? [branch.remoteRef.replace(/^refs\/heads\//, '')] : []),
        pushMappings[candidate.name]?.[remote.endpoint.remoteName] ?? '',
      ];
      if (
        names.some(
          (name) => cleanupOpenRequests(remote, name).length || remote.metadata?.branches.some((entry) => entry.name === name && entry.protected === true),
        )
      )
        throw new Error('changed');
    }
    if (candidate.reasons.some((entry) => entry.code === 'upstream-gone')) {
      const upstreams = remotes.filter((remote) => remote.endpoint.remoteName === branch.remote && remote.endpoint.fetchUrl);
      if (!upstreams.length || upstreams.some((remote) => !remote.complete || remote.heads.has(branch.remoteRef.slice(11)))) throw new Error('changed');
    }
  }

  private validateServer(
    candidate: BranchCleanupCandidate,
    local: CleanupLocalState,
    remote: CleanupRemoteState | undefined,
    pushMappings: Record<string, Record<string, string>>,
  ) {
    if (
      !remote ||
      !remote.defaultBranch ||
      !remote.heads.has(remote.defaultBranch) ||
      remote.defaultBranch === candidate.name ||
      !cleanupMetadataKnown(remote, candidate.name) ||
      remote.heads.get(candidate.name) !== candidate.oid ||
      remote.metadata?.branches.some((entry) => entry.name === candidate.name && entry.protected === true) ||
      cleanupOpenRequests(remote, candidate.name).length
    )
      throw new Error('changed');
    const locals = local.branches.filter((branch) => cleanupLocalLinks(branch, remote, candidate.name, pushMappings));
    if (
      (candidate.classification === 'orphaned' && locals.length) ||
      locals.some((branch) => branch.name === local.current || local.worktrees.some((worktree) => worktree.branch === branch.name))
    )
      throw new Error('changed');
  }

  private async deleteServerBatch(
    repo: string,
    plan: Plan,
    candidates: BranchCleanupCandidate[],
    confirmed: boolean,
    results: Outcomes,
    context: CleanupContext,
  ) {
    const first = candidates[0];
    const label = candidates.length === 1 ? first.name : `${first.remoteName} (${candidates.length})`;
    context.progress(`checking: ${label}`);
    const fresh = await this.refreshForTarget(plan, first, repo, context);
    const remote = fresh.remotes.find((entry) => entry.endpoint.id === first.comparisonId);
    if (!remote || fresh.target.endpointId !== remote.endpoint.id) throw new Error('changed');
    // The inventory is shared, but every branch must still match its own reviewed revision and safeguards.
    const eligible = candidates.filter((candidate) => {
      try {
        if (candidate.targetId !== fresh.target.id) throw new Error('changed');
        this.validateTask(candidate, plan, fresh.tasks);
        this.validateProtection(candidate, fresh, confirmed);
        this.validateServer(candidate, fresh.local, remote, fresh.preferences.pushBranches ?? {});
        return true;
      } catch (error) {
        Object.assign(results.get(candidate.id)!, failure(error, context));
        return false;
      }
    });
    if (!eligible.length) return;
    context.ensureActive();
    context.progress(`deleting: ${label}`);
    const deletions = await this.deps.remotes.delete(repo, remote.endpoint, eligible, context);
    for (const [index, candidate] of eligible.entries()) Object.assign(results.get(candidate.id)!, deletions[index]);
    const deleted = eligible.filter((_, index) => deletions[index].status === 'deleted');
    if (deleted.length) await pruneCleanupTracking(this.deps.git, repo, remote.endpoint, deleted, plan.analysis.local.config);
  }

  private validateProtection(
    candidate: BranchCleanupCandidate,
    fresh: { patterns: string[]; target: { branch: string }; remotes: CleanupRemoteState[] },
    confirmed: boolean,
  ) {
    const protection = cleanupNameProtection(candidate.name, fresh.patterns);
    if (
      protection === 'protected' ||
      (!confirmed &&
        (protection ||
          fresh.target.branch === candidate.name ||
          fresh.remotes.some((remote) => remote.defaultBranch === candidate.name || remote.metadata?.defaultBranch === candidate.name)))
    )
      throw new Error('changed');
  }

  async execute(request: ExecuteBranchCleanupRequest, context: CleanupContext): Promise<BranchCleanupResult> {
    const { plan, selected } = this.validatePlan(request, context);
    plan.used = true;
    const servers = selected.filter((candidate) => candidate.kind === 'server');
    const locals = selected.filter((candidate) => candidate.kind === 'local');
    const outcomes: BranchCleanupOutcome[] = [...servers, ...locals].map(({ id, name, kind, endpoint }) => ({
      id,
      name,
      kind,
      endpoint,
      status: 'skipped',
      message: 'cancelled',
    }));
    const results = new Map(outcomes.map((outcome) => [outcome.id, outcome]));
    for (const batch of serverCleanupBatches(servers)) {
      if (context.signal.aborted) break;
      try {
        context.ensureActive();
        await this.deleteServerBatch(request.repoPath, plan, batch, Boolean(request.confirmation), results, context);
      } catch (error) {
        for (const candidate of batch) {
          const outcome = results.get(candidate.id)!;
          if (outcome.message === 'cancelled') Object.assign(outcome, failure(error, context));
        }
      }
    }
    const blockedLocals = new Set(servers.filter((server) => results.get(server.id)?.status !== 'deleted').flatMap((server) => server.linkedLocalIds));
    for (const candidate of locals) {
      if (context.signal.aborted) break;
      const outcome = results.get(candidate.id)!;
      try {
        context.ensureActive();
        context.progress(`checking: ${candidate.name}`);
        if (blockedLocals.has(candidate.id)) throw new Error('server-not-deleted');
        const fresh = await this.refreshForTarget(plan, candidate, request.repoPath, context);
        this.validateTask(candidate, plan, fresh.tasks);
        this.validateProtection(candidate, fresh, Boolean(request.confirmation));
        this.validateLocal(candidate, fresh.local, fresh.remotes, fresh.preferences.pushBranches ?? {});
        context.progress(`deleting: ${candidate.name}`);
        await deleteCleanupLocal(this.deps.git, request.repoPath, plan.analysis.local, candidate, fresh.target, context, async () => {
          this.validatePreferences(plan, request.repoPath);
          this.validateTask(candidate, plan, (await this.deps.taskBranches?.(request.repoPath)) ?? []);
        });
        outcome.status = 'deleted';
        outcome.message = 'deleted';
      } catch (error) {
        Object.assign(outcome, failure(error, context));
      }
    }
    try {
      await cleanupDeletedBranchConfiguration(
        this.deps.git,
        request.repoPath,
        outcomes.filter((entry) => entry.kind === 'local' && entry.status === 'deleted').map((entry) => entry.name),
      );
    } catch {
      /* Preserve confirmed ref results even if optional configuration cleanup fails. */
    }
    return { outcomes, cancelled: context.signal.aborted };
  }
}
