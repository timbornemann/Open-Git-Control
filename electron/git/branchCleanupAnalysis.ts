import type { BranchCleanupCandidate } from '../../src/shared/ipc/branchCleanup';
import type { RemotePreferences } from '../../src/types/remoteTransfers';
import { cleanupNameProtection } from '../../src/shared/git/branchCleanupProtection';
import { countOutside, readCleanupHistory } from './branchCleanupHistory';
import {
  CLEANUP_OID,
  cleanupDigest,
  cleanupReason as reason,
  cleanupLocalLinks,
  cleanupMetadataKnown,
  cleanupOpenRequests,
  type CleanupAnalysis,
  type CleanupContext,
  type CleanupGit,
  type CleanupInternalTarget,
  type CleanupLocalState,
  type CleanupLocalBranch,
  type CleanupRemoteState,
} from './branchCleanupModel';

export type CleanupAnalysisInput = {
  local: CleanupLocalState;
  remotes: CleanupRemoteState[];
  preferences: RemotePreferences;
  patterns: string[];
  overrides: Record<string, string>;
  fingerprint: string;
  now: number;
};

async function makeTargets(git: CleanupGit, repo: string, input: CleanupAnalysisInput) {
  const targets: CleanupInternalTarget[] = [];
  const add = (comparisonId: string, branch: string, oid: string, name: string, extra: Pick<CleanupInternalTarget, 'localRef' | 'endpointId'>) => {
    const target = { id: cleanupDigest([comparisonId, branch, extra]).slice(0, 32), comparisonId, branch, name, oid, ...extra };
    targets.push(target);
    return target;
  };
  for (const branch of input.local.branches) add('local', branch.name, branch.oid, branch.name, { localRef: branch.ref });
  for (const remote of input.remotes.filter((entry) => entry.complete)) {
    for (const [name, oid] of remote.heads) {
      add('local', name, oid, `${remote.endpoint.remoteName}/${name} (${remote.endpoint.url})`, { endpointId: remote.endpoint.id });
      if (remote.endpoint.canDelete) add(remote.endpoint.id, name, oid, name, { endpointId: remote.endpoint.id });
    }
  }
  const choose = (id: string, defaultId?: string) =>
    Object.hasOwn(input.overrides, id)
      ? (targets.find((target) => target.comparisonId === id && target.id === input.overrides[id])?.id ?? null)
      : (defaultId ?? null);
  const remotes = input.remotes.filter((remote) => remote.complete);
  const preferred =
    remotes.find((remote) => remote.endpoint.remoteName === input.preferences.hostingRemote) ??
    remotes.find((remote) => remote.endpoint.remoteName === 'origin') ??
    (new Set(remotes.map((remote) => remote.endpoint.remoteName)).size === 1 ? remotes[0] : undefined);
  const mainCandidates = input.local.branches.filter((branch) => ['main', 'master'].includes(branch.name));
  const remoteDefault =
    preferred &&
    targets.find((target) => target.comparisonId === 'local' && target.endpointId === preferred.endpoint.id && target.branch === preferred.defaultBranch);
  let localDefault =
    (remoteDefault && targets.find((target) => target.localRef && target.branch === remoteDefault.branch)) ||
    remoteDefault ||
    (mainCandidates.length === 1 ? targets.find((target) => target.localRef === mainCandidates[0].ref) : undefined);
  // Prefer local integrations, but retain the newer server history when local main is simply behind it.
  if (!input.local.incomplete && localDefault?.localRef && remoteDefault && localDefault.oid !== remoteDefault.oid)
    if ((await countOutside(git, repo, localDefault.oid, remoteDefault.oid)) === 0) localDefault = remoteDefault;
  const comparisons = [{ id: 'local', label: 'local', targetId: choose('local', localDefault?.id) }];
  for (const remote of input.remotes.filter((entry) => entry.endpoint.canDelete))
    comparisons.push({
      id: remote.endpoint.id,
      label: `${remote.endpoint.remoteName} (${remote.endpoint.url})`,
      targetId: choose(remote.endpoint.id, targets.find((target) => target.comparisonId === remote.endpoint.id && target.branch === remote.defaultBranch)?.id),
    });
  return { targets, comparisons };
}

function decorateLocal(candidate: BranchCleanupCandidate, branch: CleanupLocalBranch, input: CleanupAnalysisInput) {
  candidate.upstream = branch.remote && branch.remoteRef ? `${branch.remote}/${branch.remoteRef.replace(/^refs\/heads\//, '')}` : undefined;
  candidate.worktrees = input.local.worktrees.filter((worktree) => worktree.branch === branch.name).map((worktree) => worktree.path);
  if (input.local.current === branch.name) candidate.blocks.push(reason('current'));
  if (candidate.worktrees.length) candidate.blocks.push(reason('worktree', candidate.worktrees.join('\n')));
  const upstreams = input.remotes.filter((remote) => remote.endpoint.remoteName === branch.remote && remote.endpoint.fetchUrl);
  if (branch.remote && branch.remote !== '.' && branch.remoteRef.startsWith('refs/heads/')) {
    const upstreamName = branch.remoteRef.slice(11);
    const gone = upstreams.length && upstreams.every((remote) => remote.complete && !remote.heads.has(upstreamName));
    if (!upstreams.length || gone) {
      candidate.reasons.push(reason(upstreams.length ? 'upstream-gone' : 'remote-removed', candidate.upstream));
      if (candidate.classification !== 'merged') candidate.classification = 'orphaned';
    }
  }
  for (const remote of input.remotes) {
    const names = new Set([branch.name]);
    if (branch.remote === remote.endpoint.remoteName && branch.remoteRef.startsWith('refs/heads/')) names.add(branch.remoteRef.slice(11));
    const push = input.preferences.pushBranches?.[branch.name]?.[remote.endpoint.remoteName];
    if (push) names.add(push);
    for (const name of names) {
      if (remote.metadata?.branches.some((entry) => entry.name === name && entry.protected === true))
        candidate.blocks.push(reason('protected', `${remote.endpoint.remoteName}/${name}`));
      const requests = cleanupOpenRequests(remote, name);
      if (requests.length) candidate.blocks.push(reason('open-request', requests.join(', ')));
    }
  }
  if (candidate.classification === 'other') candidate.reasons.push(reason('manual-review'));
  candidate.requiresForce = candidate.classification !== 'merged' && candidate.unmergedCommitCount !== 0;
  candidate.selectedByDefault = candidate.classification === 'merged' && !candidate.blocks.length;
}

function decorateServer(candidate: BranchCleanupCandidate, remote: CleanupRemoteState, input: CleanupAnalysisInput, candidates: BranchCleanupCandidate[]) {
  const name = candidate.name;
  candidate.remoteName = remote.endpoint.remoteName;
  candidate.endpoint = remote.endpoint.url;
  const locals = input.local.branches.filter((branch) => cleanupLocalLinks(branch, remote, name, input.preferences.pushBranches ?? {}));
  candidate.linkedLocalIds = candidates
    .filter((entry) => entry.kind === 'local' && locals.some((branch) => branch.name === entry.name))
    .map((entry) => entry.id);
  candidate.worktrees = input.local.worktrees.filter((worktree) => locals.some((branch) => branch.name === worktree.branch)).map((worktree) => worktree.path);
  if (candidate.worktrees.length || locals.some((branch) => branch.name === input.local.current))
    candidate.blocks.push(reason('local-work', candidate.worktrees.join('\n')));
  if (!remote.complete) candidate.blocks.push(reason('remote-unavailable', remote.problem));
  if (!remote.defaultBranch || !remote.heads.has(remote.defaultBranch)) candidate.blocks.push(reason('unknown-default'));
  else if (remote.defaultBranch === name) candidate.blocks.push(reason('remote-default'));
  if (!cleanupMetadataKnown(remote, name)) candidate.blocks.push(reason('unknown-protection', remote.problem));
  if (!remote.endpoint.canIsolate) candidate.blocks.push(reason('endpoint-isolation'));
  if (remote.metadata?.branches.some((entry) => entry.name === name && entry.protected === true)) candidate.blocks.push(reason('protected'));
  const requests = cleanupOpenRequests(remote, name);
  if (requests.length) candidate.blocks.push(reason('open-request', requests.join(', ')));
  if (
    candidate.classification !== 'merged' &&
    !locals.length &&
    !requests.length &&
    candidate.lastCommitAt !== null &&
    candidate.lastCommitAt <= input.now - 90 * 86_400_000
  ) {
    candidate.classification = 'orphaned';
    candidate.reasons.push(reason('inactive', '90'));
  }
  if (candidate.classification === 'other') candidate.blocks.push(reason('not-candidate'));
  candidate.requiresForce = candidate.classification !== 'merged';
}

export async function analyzeBranchCleanup(git: CleanupGit, repo: string, input: CleanupAnalysisInput, context: CleanupContext): Promise<CleanupAnalysis> {
  const { targets, comparisons } = await makeTargets(git, repo, input);
  const candidates: BranchCleanupCandidate[] = [];
  const protectedNames = new Set(input.remotes.flatMap((remote) => [remote.defaultBranch, remote.metadata?.defaultBranch ?? '']).filter(Boolean));
  const activeTargetIds = new Set(comparisons.map((comparison) => comparison.targetId));
  const activeTargets = targets.filter((target) => activeTargetIds.has(target.id));
  const urlsByEndpoint = new Map(input.remotes.map(({ endpoint }) => [endpoint.id, endpoint.url]));
  for (const target of activeTargets) protectedNames.add(target.branch);
  const targetsByComparison = new Map(activeTargets.map((target) => [target.comparisonId, target]));
  const tip = (name: string, oid: string, comparisonId: string, remotes: CleanupRemoteState[]) => {
    const target = targetsByComparison.get(comparisonId);
    const requests = remotes.flatMap((remote) =>
      (remote.metadata?.mergedRequests ?? []).filter(
        (request) => request.sourceBranch === name && request.headSha === oid && request.targetBranch === target?.branch && CLEANUP_OID.test(request.mergeSha),
      ),
    );
    return { name, oid, comparisonId, target, requests };
  };
  context.progress('branches');
  const locals = input.local.branches.map((branch) => ({ branch, ...tip(branch.name, branch.oid, 'local', input.remotes) }));
  const servers = input.remotes
    .filter((entry) => entry.endpoint.canDelete)
    .flatMap((remote) => [...remote.heads].map(([name, oid]) => ({ remote, ...tip(name, oid, remote.endpoint.id, [remote]) })));
  const history = await readCleanupHistory(git, repo, [...locals, ...servers], input.local.incomplete, context);
  const base = (kind: 'local' | 'server', { name, oid, comparisonId, target, requests }: ReturnType<typeof tip>): BranchCleanupCandidate => {
    context.ensureActive();
    const count = history.count(oid, target);
    const request = count !== 0 && requests.find((entry) => history.count(entry.mergeSha, target) === 0);
    const proof = request ? `#${request.number}` : '';
    const merged = count === 0 || Boolean(proof);
    const candidate: BranchCleanupCandidate = {
      id: cleanupDigest([kind, comparisonId, name]).slice(0, 32),
      kind,
      name,
      ref: `refs/heads/${name}`,
      oid,
      comparisonId,
      targetId: target?.id ?? null,
      lastCommitAt: history.dates.get(oid) ?? null,
      unmergedCommitCount: count,
      classification: merged ? 'merged' : 'other',
      reasons: merged ? [reason(proof ? 'merged-request' : 'merged', proof || target?.name)] : [],
      blocks: [],
      worktrees: [],
      requiresForce: false,
      selectedByDefault: false,
      linkedLocalIds: [],
    };
    if (!target) candidate.blocks.push(reason('missing-target'));
    if (input.local.incomplete || (target && count === null)) candidate.blocks.push(reason('incomplete-history'));
    if (input.local.operation) candidate.blocks.push(reason('operation', input.local.operation));
    const protection = cleanupNameProtection(name, input.patterns);
    if (protection) candidate.blocks.push(reason(protection));
    const isComparisonRef = activeTargets.some((active) =>
      kind === 'local'
        ? active.localRef === candidate.ref
        : active.branch === name && active.endpointId && urlsByEndpoint.get(active.endpointId) === urlsByEndpoint.get(comparisonId),
    );
    if (isComparisonRef) candidate.blocks.push(reason('protected'));
    else if (!protection && protectedNames.has(name)) candidate.blocks.push(reason('other-comparison'));
    return candidate;
  };

  for (const entry of locals) {
    const { branch } = entry;
    const candidate = base('local', entry);
    candidate.lastCommitAt = branch.lastCommitAt;
    decorateLocal(candidate, branch, input);
    candidates.push(candidate);
  }
  for (const entry of servers) {
    const candidate = base('server', entry);
    decorateServer(candidate, entry.remote, input, candidates);
    candidates.push(candidate);
  }
  return {
    local: input.local,
    remotes: input.remotes,
    candidates,
    targets,
    comparisons,
    fingerprint: input.fingerprint,
    warnings: input.remotes.filter((remote) => remote.problem).map((remote) => `${remote.endpoint.remoteName} (${remote.endpoint.url}): ${remote.problem}`),
  };
}
