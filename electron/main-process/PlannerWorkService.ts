import { nativeMessage, nativeErrorMessage } from './nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'node:crypto';
import type { GitRunner } from '../git/GitRunner';
import { physicalPathKey } from '../git/RepositoryCommonDirectory';
import { activePlannerBranch, plannerWorkReferenceKey } from '../../src/shared/plannerWork';
import type { PlannerBranchReference, PlannerChangeRequestReference, PlannerItem, PlannerProject } from '../../src/types/projectPlanner';
import type {
  PlannerStartWorkRequest,
  PlannerStartWorkResult,
  PlannerUpdateWorkRequest,
  PlannerWorkDetails,
  PlannerWorkInspection,
  PlannerWorkRequest,
  PlannerWorkChangeRequest,
  PlannerWorkGetRequest,
} from '../../src/types/plannerWork';
import { normalizePlannerReferences } from './plannerReferences';
import type { PlannerWorkCache } from './PlannerWorkCache';
import type { PlannerHostingReader } from './PlannerWorkHosting';
import { loadWorkItem, carryWorkItem, saveWorkItem, workContent, workDigest } from './PlannerWorkStore';
import { assertWorkIdle, suggestWorkBranch, workBases, workSha, workState, type WorkGit } from './plannerWorkInspection';
import { readWorkHistory } from './plannerWorkHistory';
import { checkWorkCompletion } from './plannerWorkCompletion';
import { BranchChangeService } from './BranchChangeService';
import type { BranchChangeResult } from '../../src/shared/ipc/branchChange';
import { checkoutPlannerWork, branchChangeNeedsReview } from './plannerWorkCheckout';
import type { PlannerWorkRegistry } from './PlannerWorkRegistry';
import { PlannerWorkAssignments } from './PlannerWorkAssignments';
import type { PlannerWorkRecovery, WorkRecovery } from './PlannerWorkRecovery';
import { mergeWorkReferences } from './plannerWorkReferences';
import { notifyProjectPlannerDataChanged } from './projectPlannerStore';

export type PlannerWorkContext = { ownerId: number; signal: AbortSignal; ensureActive(): void; progress?(message: string): void };
type Plan = {
  inspection: PlannerWorkInspection;
  source: ReturnType<typeof loadWorkItem>;
  snapshot: string;
  branchSha: string;
  owner: number;
  repo: string;
  account: string;
  expires: number;
};
const emptyDetails = (itemId: string, workflowId?: string): PlannerWorkDetails => ({ itemId, workflowId, commits: [], requests: [] });

export class PlannerWorkService {
  private readonly plans = new Map<string, Plan>();
  private readonly refreshes = new Map<string, Promise<PlannerWorkDetails>>();
  private readonly assignments: PlannerWorkAssignments;
  private readonly registry: PlannerWorkRegistry;
  private readonly recovery: PlannerWorkRecovery;
  readonly branchChanges: BranchChangeService;
  constructor(
    private readonly git: GitRunner,
    private readonly cache: PlannerWorkCache,
    private readonly hosting: PlannerHostingReader,
    branchChanges?: BranchChangeService,
  ) {
    this.assignments = new PlannerWorkAssignments(git, cache);
    this.registry = this.assignments.registry;
    this.recovery = this.assignments.recovery;
    this.branchChanges = branchChanges || new BranchChangeService(git, cache);
  }
  async protectedBranches(repo: string) {
    return this.assignments.protectedBranches(repo);
  }
  async detached(repo: string, itemIds: string[]) {
    await this.registry.forget(repo, itemIds);
  }
  async renamed(repo: string, before: string, after: string) {
    await this.assignments.renamed(repo, before, after);
  }
  private reader(context: PlannerWorkContext): WorkGit {
    return {
      run: (repo, args) => {
        context.ensureActive();
        return this.git.run(repo, args, { signal: context.signal, envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } });
      },
    };
  }
  async inspect(request: PlannerWorkRequest, context: PlannerWorkContext): Promise<PlannerWorkInspection> {
    context.ensureActive();
    const pending = await this.recovery.read(request.repoPath, request.itemId);
    if (pending) {
      const recovery = pending.value;
      if ((await this.reader(context).run(request.repoPath, ['symbolic-ref', '--short', 'HEAD'])).trim() !== recovery.branch)
        throw new NativeMessageError('backend.plannerWork.recoverUnfinishedTaskCheckoutOnBranchBranchBefore', { branch: recovery.branch });
      return {
        planId: '',
        item: recovery.item,
        suggestedName: recovery.branch,
        bases: [],
        defaultBase: '',
        changes: [],
        worktrees: [],
        existing: activePlannerBranch(recovery.item),
        recoveryId: pending.id,
        requiresChangesReview: recovery.requiresChangesReview,
      };
    }
    const source = await this.assignments.load(request.repoPath, request.itemId, () => context.ensureActive(), context.signal);
    await this.registry.record(request.repoPath, source.data.items);
    const git = this.reader(context);
    await assertWorkIdle(git, request.repoPath);
    const [state, bases] = await Promise.all([workState(git, request.repoPath), workBases(git, request.repoPath)]);
    if (!state.head) throw new NativeMessageError('backend.plannerWork.createInitialCommitBeforeStartingTaskWork');
    const current = activePlannerBranch(source.item);
    const existing = current?.completedBy ? undefined : current;
    const branchSha = existing ? await workSha(git, request.repoPath, `refs/heads/${existing.name}`) : '';
    const inspection: PlannerWorkInspection = {
      planId: randomUUID(),
      item: source.item,
      suggestedName:
        existing?.name ||
        this.availableName(
          source.item,
          bases.bases.map((entry) => entry.ref),
        ),
      ...bases,
      changes: state.changes,
      worktrees: state.worktrees,
      existing,
    };
    this.plans.set(inspection.planId, {
      inspection,
      source,
      snapshot: state.digest,
      branchSha,
      owner: context.ownerId,
      repo: physicalPathKey(request.repoPath),
      account: this.hosting.version(),
      expires: Date.now() + 15 * 60_000,
    });
    for (const [id, plan] of this.plans) if (plan.expires < Date.now() || this.plans.size > 128) this.plans.delete(id);
    return inspection;
  }
  private availableName(item: PlannerItem, refs: string[]) {
    const suggestion = suggestWorkBranch(item);
    let name = suggestion;
    for (let suffix = 2; refs.includes(`refs/heads/${name}`); suffix++) name = `${suggestion.slice(0, 79 - String(suffix).length)}-${suffix}`;
    return name;
  }
  async start(request: PlannerStartWorkRequest, context: PlannerWorkContext): Promise<PlannerStartWorkResult> {
    const plan = this.plans.get(request.planId);
    if (
      !plan ||
      plan.owner !== context.ownerId ||
      plan.repo !== physicalPathKey(request.repoPath) ||
      plan.source.item.id !== request.itemId ||
      plan.expires < Date.now()
    )
      throw new NativeMessageError('backend.plannerWork.workPreviewExpiredReviewItAgain');
    this.plans.delete(request.planId);
    return this.git.withExclusiveWrite(
      request.repoPath,
      'planner:startWork',
      async (exclusive) => {
        const git: WorkGit = {
          run: (repo, args) => {
            context.ensureActive();
            return exclusive.run(repo, args, { envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } });
          },
        };
        context.ensureActive();
        if (this.hosting.version() !== plan.account || loadWorkItem(request.repoPath, request.itemId).revision !== plan.source.revision)
          throw new NativeMessageError('backend.plannerWork.taskHostingSessionChangedReviewWorkPreviewAgain');
        await assertWorkIdle(git, request.repoPath);
        const state = await workState(git, request.repoPath);
        if (state.digest !== plan.snapshot) throw new NativeMessageError('backend.plannerWork.headWorktreesLocalChangesChangedAfterReviewReview');
        if (state.changes.length && !request.acceptChanges)
          throw new NativeMessageError('backend.plannerWork.confirmCarryingWorkingTreeChangesBeforeContinuing');
        if (typeof request.acceptChanges !== 'boolean') throw new NativeMessageError('backend.plannerWork.invalidWorkingTreeConfirmation');
        const name = String(request.branchName || '').trim();
        if (!name || name.length > 1024 || name.startsWith('-')) throw new NativeMessageError('backend.plannerWork.invalidWorkBranchName');
        await git.run(request.repoPath, ['check-ref-format', '--branch', name]);
        const duplicate = plan.source.data.items.find((item) => item.id !== request.itemId && activePlannerBranch(item)?.name === name);
        if (duplicate) throw new NativeMessageError('backend.plannerWorkRegistry.branchAlreadyAssignedTaskTitle', { title: duplicate.title });
        await this.registry.assertAvailable(request.repoPath, request.itemId, name);
        const occupied = state.worktrees.find((entry) => entry.branch === name && physicalPathKey(entry.path) !== physicalPathKey(request.repoPath));
        if (occupied) throw new NativeMessageError('backend.plannerWork.branchAssignedAnotherWorktreePath', { path: occupied.path });
        const existing = plan.inspection.existing;
        const base = plan.inspection.bases.find((entry) => entry.ref === request.baseRef);
        const branchSha = await workSha(git, request.repoPath, `refs/heads/${name}`);
        if (existing) {
          if (name !== existing.name || !branchSha || branchSha !== plan.branchSha)
            throw new NativeMessageError('backend.plannerWork.assignedBranchChangedMissingRestoreItArchiveAssignment');
        } else if (!base || (await workSha(git, request.repoPath, base.ref)) !== base.sha || branchSha)
          throw new NativeMessageError('backend.plannerWork.baseChangedBranchNameAlreadyInUseReview');
        const baseItem = existing ? undefined : await this.targetTask(git, request.repoPath, base!.sha, plan.source.item, plan.source.project);
        const references = mergeWorkReferences(plan.source.item.references, baseItem?.references);
        const branch: PlannerBranchReference = existing
          ? { ...existing, automationPaused: false }
          : {
              id: randomUUID(),
              projectId: plan.source.project.id,
              name,
              baseRef: base!.ref,
              baseSha: base!.sha,
              startedAt: Date.now(),
              automationPaused: false,
            };
        references.branches = [...references.branches.filter((entry) => entry.id !== branch.id), branch];
        references.activeWorkflowId = branch.id;
        const item = { ...plan.source.item, status: 'in-progress' as const, references: normalizePlannerReferences(references) };
        const requiresChangesReview = plan.inspection.changes.length > 0;
        const recoveryId = await this.recovery.prepare(
          request.repoPath,
          { item, project: plan.source.project, branch: name, requiresChangesReview },
          () => !context.signal.aborted,
        );
        let changedBranch = false;
        let branchChange: BranchChangeResult | undefined;
        try {
          context.progress?.(nativeMessage('output.plannerWork.creatingAndCheckingOutTaskBranch'));
          context.ensureActive();
          await this.revalidateStart(request, plan, git);
          branchChange = await checkoutPlannerWork(this.branchChanges, request, plan.inspection, plan.branchSha, exclusive, context);
          if (branchChangeNeedsReview(branchChange)) {
            changedBranch = branchChange!.switched;
            throw new Error(branchChange!.error || nativeMessage('backend.plannerWork.branchChangeDidNotFinish'));
          }
          changedBranch = true;
          context.ensureActive();
          if ((await git.run(request.repoPath, ['symbolic-ref', '--short', 'HEAD'])).trim() !== name)
            throw new NativeMessageError('backend.plannerWork.activeBranchChangedDuringCheckout');
          const saved = carryWorkItem(request.repoPath, item, plan.source.project, [plan.source.revision, ...(baseItem ? [workDigest(baseItem)] : [])]);
          await this.registry.record(request.repoPath, [saved]);
          await this.recovery.complete(request.repoPath, request.itemId, recoveryId);
          return { branch: name, item: saved, branchChange };
        } catch (error) {
          if (!changedBranch) {
            const head = await exclusive.run(request.repoPath, ['symbolic-ref', '--short', 'HEAD'], { ignoreAbort: true }).catch(() => '');
            changedBranch = head.trim() === name;
          }
          if (!changedBranch) {
            await this.recovery.complete(request.repoPath, request.itemId, recoveryId);
          }
          if (!changedBranch) throw error;
          return {
            branch: name,
            recoveryId,
            requiresChangesReview,
            branchChange,
            error: nativeMessage('backend.plannerWork.branchCheckoutFinishedButTaskAssignmentCouldNot', { detail: nativeErrorMessage(error) }),
          };
        }
      },
      context.signal,
    );
  }
  private async revalidateStart(request: PlannerStartWorkRequest, plan: Plan, git: WorkGit) {
    if (
      (await workState(git, request.repoPath)).digest !== plan.snapshot ||
      loadWorkItem(request.repoPath, request.itemId).revision !== plan.source.revision ||
      this.hosting.version() !== plan.account ||
      (!plan.inspection.existing &&
        (await workSha(git, request.repoPath, request.baseRef)) !== plan.inspection.bases.find((entry) => entry.ref === request.baseRef)?.sha)
    )
      throw new NativeMessageError('backend.plannerWork.reviewedWorkingStateChangedBeforeCheckoutReviewIt');
  }
  private async targetTask(git: WorkGit, repo: string, sha: string, item: PlannerItem, project: PlannerProject): Promise<PlannerItem | undefined> {
    const text = await git.run(repo, ['show', `${sha}:.Open-Git-Control/planning.json`]).catch(() => '');
    if (!text) return;
    if (Buffer.byteLength(text) > 8 * 1024 ** 2) throw new NativeMessageError('backend.plannerWork.targetPlanningFileTooLarge');
    const document = JSON.parse(text) as { projects?: PlannerProject[]; items?: PlannerItem[] };
    if (!Array.isArray(document.projects) || !Array.isArray(document.items) || document.projects.length !== 1 || document.projects[0].id !== project.id)
      throw new NativeMessageError('backend.plannerWork.baseBranchContainsDifferentPlanningProjectReconcilePlanning');
    const target = document.items.find((entry) => entry.id === item.id);
    if (target && workDigest(workContent(target)) !== workDigest(workContent(item)))
      throw new NativeMessageError('backend.plannerWork.baseBranchContainsConflictingTaskContentReconcileIt');
    mergeWorkReferences(item.references, target?.references);
    return target;
  }
  async get(request: PlannerWorkGetRequest): Promise<PlannerWorkDetails> {
    if (request.listRecoveries) return { ...emptyDetails(request.itemId), recoveries: await this.recoveries(request.repoPath) };
    const { item } = loadWorkItem(request.repoPath, request.itemId);
    const branch = request.workflowId ? item.references?.branches.find((entry) => entry.id === request.workflowId) : activePlannerBranch(item);
    if (!branch) return { ...emptyDetails(item.id), revision: workDigest(item) };
    const result = await this.cache.read<PlannerWorkDetails & { hostingVersion?: string }>(request.repoPath, `${item.id}:${branch.id}`);
    if (result && (result.itemId !== item.id || result.workflowId !== branch.id || !Array.isArray(result.commits) || !Array.isArray(result.requests)))
      throw new NativeMessageError('backend.plannerWork.invalidPlannerWorkCache');
    const { hostingVersion, ...details } = result || { ...emptyDetails(item.id, branch.id), hostingVersion: undefined };
    if (hostingVersion !== this.hosting.version()) delete details.hostingRepository;
    return { ...details, revision: workDigest(item) };
  }
  private async recoveries(repo: string) {
    const found: Array<{ recoveryId: string; item: PlannerItem }> = [];
    for (const recovery of await this.recovery.list(repo)) found.push({ recoveryId: recovery.id, item: recovery.value.item });
    if (!found.length) return found;
    const head = (
      await this.git.run(repo, ['symbolic-ref', '--short', 'HEAD'], { envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } })
    ).trim();
    return found.filter((entry) => activePlannerBranch(entry.item)?.name === head);
  }
  async refresh(request: PlannerWorkRequest, context: PlannerWorkContext) {
    const key = workDigest([physicalPathKey(request.repoPath), request.itemId]);
    // Each owner retains its own cancellation/authorization scope.
    const scopedKey = `${context.ownerId}:${key}`;
    const pending = this.refreshes.get(scopedKey);
    if (pending) return pending;
    const work = this.refreshWork(request, context).finally(() => this.refreshes.delete(scopedKey));
    this.refreshes.set(scopedKey, work);
    return work;
  }
  private async refreshWork(request: PlannerWorkRequest, context: PlannerWorkContext) {
    const source = await this.assignments.load(request.repoPath, request.itemId, () => context.ensureActive(), context.signal);
    const branch = activePlannerBranch(source.item);
    if (!branch) return emptyDetails(source.item.id);
    const previous = await this.get({ repoPath: request.repoPath, itemId: request.itemId });
    let details = await readWorkHistory(this.reader(context), request.repoPath, branch, previous);
    delete details.completion;
    const version = this.hosting.version();
    try {
      const remote = await this.hosting.read(request.repoPath, branch, context.signal);
      context.ensureActive();
      if (version !== this.hosting.version()) throw new NativeMessageError('backend.plannerWorkHosting.hostingSessionChangedDuringRefresh');
      details = {
        ...details,
        requests: remote.requests,
        hostingRepository: remote.repository,
        remoteCheckedAt: remote.checkedAt,
        error: details.historyIncomplete ? nativeMessage('backend.plannerWork.localHistoryIncomplete') : undefined,
      };
      const references = structuredClone(source.item.references!);
      const currentBranch = references.branches.find((entry) => entry.id === branch.id)!;
      if (!currentBranch.repository && remote.source) currentBranch.repository = remote.source;
      const target = branch.baseRef.replace(/^refs\/(?:heads\/|remotes\/[^/]+\/)/, '');
      const candidates = remote.requests.filter(
        (entry) =>
          !references.pullRequests.some(
            (reference) => reference.workflowId !== branch.id && plannerWorkReferenceKey(reference) === plannerWorkReferenceKey(entry),
          ) &&
          entry.headSha !== branch.baseSha &&
          entry.targetBranch === target &&
          (entry.createdAt || 0) >= branch.startedAt - 60_000 &&
          (entry.headSha === details.headSha || details.commits.some((commit) => commit.state === 'current' && commit.sha === entry.headSha)),
      );
      if (!references.pullRequests.some((entry) => entry.workflowId === branch.id) && candidates.length === 1)
        references.pullRequests.push(this.reference(candidates[0]));
      const completion = await checkWorkCompletion(this.reader(context), request.repoPath, references, details);
      details.completion = completion.completion;
      const complete = !branch.automationPaused && !branch.completedBy && Boolean(completion.request);
      if (complete) currentBranch.completedBy = plannerWorkReferenceKey(completion.request!);
      if (workDigest(references) !== workDigest(source.item.references) || complete) {
        context.ensureActive();
        await this.git.withExclusiveWrite(
          request.repoPath,
          'planner:recordWork',
          async (git) => {
            context.ensureActive();
            if (version !== this.hosting.version()) throw new NativeMessageError('backend.plannerWorkHosting.hostingSessionChangedDuringRefresh');
            const reader: WorkGit = { run: (repo, args) => git.run(repo, args, { envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } }) };
            if (complete && (await workSha(reader, request.repoPath, `refs/heads/${branch.name}`)) !== (details.branchMissing ? '' : details.headSha))
              throw new NativeMessageError('backend.plannerWork.workBranchChangedDuringRefreshRefreshItAgain');
            saveWorkItem(request.repoPath, { ...source.item, references, ...(complete ? { status: 'done' as const } : {}) }, source.revision);
          },
          context.signal,
        );
      }
    } catch (error) {
      context.ensureActive();
      details = { ...details, hostingRepository: undefined, completion: undefined, error: nativeErrorMessage(error) };
    }
    context.ensureActive();
    await this.cache.write(request.repoPath, `${source.item.id}:${branch.id}`, { ...details, hostingVersion: version }, () => !context.signal.aborted);
    await this.registry.record(request.repoPath, [loadWorkItem(request.repoPath, request.itemId).item]);
    const visible = (entry: PlannerWorkDetails) => [
      entry.headSha,
      entry.commits,
      entry.requests,
      entry.error,
      entry.branchMissing,
      entry.historyIncomplete,
      entry.completion,
    ];
    if (workDigest(visible(previous)) !== workDigest(visible(details))) notifyProjectPlannerDataChanged();
    return { ...details, revision: loadWorkItem(request.repoPath, request.itemId).revision };
  }
  private reference(entry: PlannerChangeRequestReference): PlannerChangeRequestReference {
    return {
      workflowId: entry.workflowId,
      provider: entry.provider,
      server: entry.server,
      repositoryId: entry.repositoryId,
      fullPath: entry.fullPath,
      id: entry.id,
      number: entry.number,
      url: entry.url,
    };
  }
  async update(request: PlannerUpdateWorkRequest, context: PlannerWorkContext) {
    if (!['automation', 'attach-pr', 'detach-pr', 'archive', 'recover', 'assign-branch'].includes(request.action))
      throw new NativeMessageError('backend.plannerWork.invalidWorkUpdateAction');
    let chosen: PlannerWorkChangeRequest | undefined;
    const version = this.hosting.version();
    if (request.action === 'attach-pr') {
      const branch = activePlannerBranch(loadWorkItem(request.repoPath, request.itemId).item);
      if (!branch) throw new NativeMessageError('backend.plannerWork.noActiveWorkBranch');
      const remote = await this.hosting.read(request.repoPath, branch, context.signal);
      chosen = remote.requests.find((entry) => plannerWorkReferenceKey(entry) === plannerWorkReferenceKey(request.reference));
      if (!chosen || chosen.workflowId !== branch.id) throw new NativeMessageError('backend.plannerWork.refreshChangeRequestsAndChooseVerifiedMatchingSource');
    }
    const saved = await this.git.withExclusiveWrite(
      request.repoPath,
      'planner:updateWork',
      async (exclusive) => {
        context.ensureActive();
        const git: WorkGit = {
          run: (repo, args) => {
            context.ensureActive();
            return exclusive.run(repo, args, { envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } });
          },
        };
        if (request.action === 'recover') {
          await assertWorkIdle(git, request.repoPath);
          const recovery = await this.cache.read<WorkRecovery>(request.repoPath, request.recoveryId, true);
          if (
            !recovery ||
            recovery.item.id !== request.itemId ||
            (await exclusive.run(request.repoPath, ['symbolic-ref', '--short', 'HEAD'])).trim() !== recovery.branch
          )
            throw new NativeMessageError('backend.plannerWork.recoveryNoLongerMatchesTaskAndBranch');
          if (recovery.requiresChangesReview && request.acceptRecoveredChanges !== true)
            throw new NativeMessageError('backend.plannerWork.reviewSavedChangesAndConfirmTheirRestorationIntentional');
          if ((await exclusive.run(request.repoPath, ['diff', '--name-only', '--diff-filter=U', '-z'])).length)
            throw new NativeMessageError('backend.plannerWork.resolveRemainingConflictsBeforeRecoveringTaskAssignment');
          const saved = carryWorkItem(request.repoPath, recovery.item, recovery.project, [request.expectedRevision]);
          await this.registry.record(request.repoPath, [saved]);
          await this.recovery.complete(request.repoPath, request.itemId, request.recoveryId);
          return saved;
        }
        const source = loadWorkItem(request.repoPath, request.itemId);
        if (source.revision !== request.expectedRevision || version !== this.hosting.version())
          throw new NativeMessageError('backend.plannerWork.taskAccountChangedReviewItBeforeUpdatingReferences');
        const branch = activePlannerBranch(source.item);
        if (!branch) throw new NativeMessageError('backend.plannerWork.taskHasNoActiveBranchInProject');
        if (request.action === 'automation' && typeof request.paused !== 'boolean')
          throw new NativeMessageError('backend.plannerWork.invalidStatusAutomationChoice');
        if (request.action === 'attach-pr') {
          const history = await readWorkHistory(git, request.repoPath, branch, await this.get({ repoPath: request.repoPath, itemId: request.itemId }));
          if (
            !history.headSha ||
            (!history.commits.some((entry) => entry.state === 'current' && entry.sha === chosen!.headSha) && history.headSha !== chosen!.headSha)
          )
            throw new NativeMessageError('backend.plannerWork.selectedPRSourceRevisionDoesNotMatchTask');
        }
        const references = structuredClone(source.item.references!);
        if (request.action === 'assign-branch') {
          await assertWorkIdle(git, request.repoPath);
          await git.run(request.repoPath, ['check-ref-format', '--branch', request.branchName]);
          if (!(await workSha(git, request.repoPath, `refs/heads/${request.branchName}`)))
            throw new NativeMessageError('backend.plannerWork.chooseExistingLocalBranch');
          await this.registry.assertAvailable(request.repoPath, request.itemId, request.branchName);
          references.branches = references.branches.map((entry) =>
            entry.id === branch.id ? { ...entry, name: request.branchName, automationPaused: true } : entry,
          );
        }
        if (request.action === 'automation')
          references.branches = references.branches.map((entry) => (entry.id === branch.id ? { ...entry, automationPaused: request.paused } : entry));
        if (request.action === 'archive') delete references.activeWorkflowId;
        if (request.action === 'detach-pr')
          references.pullRequests = references.pullRequests.filter(
            (entry) => !(entry.workflowId === branch.id && plannerWorkReferenceKey(entry) === request.id),
          );
        if (request.action === 'attach-pr') {
          references.pullRequests = [
            ...references.pullRequests.filter((entry) => entry.workflowId !== branch.id || plannerWorkReferenceKey(entry) !== plannerWorkReferenceKey(chosen!)),
            this.reference(chosen!),
          ];
        }
        context.ensureActive();
        const saved = saveWorkItem(request.repoPath, { ...source.item, references: normalizePlannerReferences(references) }, source.revision);
        await this.registry.record(request.repoPath, [saved]);
        return saved;
      },
      context.signal,
    );
    if (request.action === 'automation' && !request.paused) {
      // Re-evaluate immediately, outside the write lock. A concurrent manual edit
      // still wins through refreshWork's task revision guard.
      await this.refreshWork(request, context);
      context.ensureActive();
      return loadWorkItem(request.repoPath, request.itemId).item;
    }
    return saved;
  }
}
