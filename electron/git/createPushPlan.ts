import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { randomUUID } from 'crypto';
import { assertPushSourceUnchanged } from './remoteSnapshot';
import { capturePushRefs } from './capturePushRefs';
import { referencedLfsObjects, lfsEndpoint } from './GitLfsTransfers';
import { assertGroupedCredentialChoices } from './groupedRemotePush';
import { isolatedPushEnvironment, normalizeTargetBranches, resolvePushTargetUrls, remoteName, remoteUrl } from './remoteTransferValidation';
import { digest, boundCredentialGenerations, PLAN_LIFETIME, type Runner, type StoredPlan, type RemoteTransferContext } from './remoteTransferModels';
import type { PublishedRef } from './remotePushResults';
import type { GitRemoteSnapshotDto, GitPushPlanDto, GitPushTargetDto, RemotePreferences, RemoteTransferOperations } from '../../src/types/remoteTransfers';
import { createRemoteSelectionSnapshot } from '../../src/shared/git/remoteTransferSelection';

type Dependencies = {
  git: Runner;
  getPreferences: () => RemotePreferences;
  getRemotes: () => Promise<GitRemoteSnapshotDto>;
  fingerprint: () => Promise<string>;
  getCredentialGeneration?: (id: string) => number;
  advertised: (target: GitPushTargetDto, refs: PublishedRef[]) => Promise<Map<string, string>>;
  connectionId: (name: string, url: string) => string | null;
  prepare?: () => Promise<{ snapshot: GitRemoteSnapshotDto; fingerprint: string }>;
};

async function planningContext(dependencies: Dependencies) {
  if (dependencies.prepare) return dependencies.prepare();
  const fingerprint = await dependencies.fingerprint();
  return { fingerprint, snapshot: await dependencies.getRemotes() };
}

function assertReviewedSelection(input: RemoteTransferOperations['planPush']['input'], snapshot: GitRemoteSnapshotDto, preferences: RemotePreferences) {
  if (
    (input.expectedBranch !== undefined && input.expectedBranch !== snapshot.branch) ||
    (input.expectedSelection !== undefined &&
      JSON.stringify(input.expectedSelection) !== JSON.stringify(createRemoteSelectionSnapshot('push', snapshot, preferences, input.remoteNames)))
  )
    throw new NativeMessageError('backend.createPushPlan.branchRemoteAccountBindingChangedOpenSelectionAgain');
}

export async function createPushPlan(
  repoPath: string,
  input: RemoteTransferOperations['planPush']['input'],
  context: RemoteTransferContext,
  dependencies: Dependencies,
): Promise<StoredPlan> {
  context.onProgress?.(nativeMessage('output.createPushPlan.preparingPushCheckingRepositorySettings'));
  const { snapshot, fingerprint: initialFingerprint } = await planningContext(dependencies);
  const credentialGenerations = Object.fromEntries(
    (dependencies.getPreferences().bindings ?? [])
      .filter((binding) => binding.repository && binding.credentialMode !== 'system')
      .map((binding) => [binding.repository!.connectionId, dependencies.getCredentialGeneration?.(binding.repository!.connectionId) ?? 0]),
  );
  if (!Array.isArray(input.remoteNames) || !input.remoteNames.length || input.remoteNames.length > 32)
    throw new NativeMessageError('backend.createPushPlan.selectLeastOnePushRemote');
  assertReviewedSelection(input, snapshot, dependencies.getPreferences());
  const targetUrls = resolvePushTargetUrls(input.targetUrls, snapshot, input.remoteNames);
  const targetBranches = input.targetBranches ? normalizeTargetBranches(input.targetBranches, input.remoteNames) : {};
  if (input.force !== undefined && typeof input.force !== 'boolean') throw new NativeMessageError('backend.createPushPlan.invalidPushMode');
  const { sourceBranch, destinationRef, sourceOid, branchRefs, tagNames, tagRefs, refs } = await capturePushRefs(
    repoPath,
    dependencies.git,
    snapshot.branch,
    input,
  );
  const id = randomUUID();
  context.onProgress?.(nativeMessage('output.createPushPlan.preparingPushCheckingGitLFSFiles'));
  const lfsObjects = await referencedLfsObjects(
    repoPath,
    refs.map((ref) => ref.sourceOid),
    dependencies.git,
    { signal: context.signal },
  );
  const targets: GitPushTargetDto[] = [];
  for (const name of [...new Set(input.remoteNames.map(remoteName))]) {
    const targetDestinationRef = targetBranches[name] ? `refs/heads/${targetBranches[name]}` : destinationRef;
    await dependencies.git.run(repoPath, ['check-ref-format', targetDestinationRef]);
    const remote = snapshot.remotes.find((candidate) => candidate.name === name);
    if (!remote) throw new NativeMessageError('backend.createPushPlan.unknownPushRemote');
    const grouped = remote.pushUrls.length > 1 && !snapshot.supportsPushUrlIsolation;
    if (grouped && input.force) throw new NativeMessageError('backend.createPushPlan.forceLeaseRequiresIsolatedPushURLsUpdateGit');
    for (const value of targetUrls[name]) {
      const url = remoteUrl(value);
      const target: GitPushTargetDto = { id: digest([id, name, url]).slice(0, 32), remoteName: name, url, destinationRef: targetDestinationRef, sourceOid };
      if (lfsObjects.length)
        target.lfsEndpoint = await lfsEndpoint(
          repoPath,
          name,
          dependencies.git,
          isolatedPushEnvironment(name, url, snapshot.supportsPushUrlIsolation),
          true,
          url,
        );
      if (grouped) target.grouped = true;
      if (input.force)
        target.leaseOid = (await dependencies.advertised(target, [{ sourceOid, destinationRef: targetDestinationRef }])).get(targetDestinationRef) ?? null;
      targets.push(target);
    }
  }
  if (!targets.length || targets.length > 64) throw new NativeMessageError('backend.createPushPlan.invalidPushEndpointCount');
  const marker = `__ogc_transfer_scan_${id}__`;
  const dto: GitPushPlanDto = {
    id,
    repoPath,
    sourceOid,
    branch: snapshot.branch,
    ...(input.sourceBranch === undefined ? {} : { sourceBranch }),
    ...(branchRefs ? { branchRefs } : {}),
    ...(tagRefs.length ? { tagRefs } : {}),
    tagNames,
    force: input.force === true,
    targets,
    secretScanArgs: [marker, ...refs.map((ref) => `${ref.sourceOid}:${ref.destinationRef}`)],
    ...(lfsObjects.length ? { lfsObjects } : {}),
  };
  const fingerprint = await dependencies.fingerprint();
  context.onProgress?.(nativeMessage('output.createPushPlan.preparingPushVerifyingSelectedSourcesAndDestinations'));
  if (fingerprint !== initialFingerprint) throw new NativeMessageError('backend.createPushPlan.remoteConfigurationAccountBindingsChangedWhilePlanningReview');
  context.ensureActive();
  await assertPushSourceUnchanged(repoPath, dependencies.git, dto);
  const connections = Object.fromEntries(targets.map((target) => [target.id, dependencies.connectionId(target.remoteName, target.url)]));
  assertGroupedCredentialChoices(targets, connections);
  return {
    dto,
    refs,
    fingerprint,
    ownerId: context.ownerId,
    generation: context.generation,
    expiresAt: Date.now() + PLAN_LIFETIME,
    executed: false,
    connections,
    credentialGenerations: boundCredentialGenerations(connections, credentialGenerations),
  };
}
