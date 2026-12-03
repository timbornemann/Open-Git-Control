import { nativeMessage, nativeErrorMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { GitPushTargetDto, GitPushTargetResultDto } from '../../src/types/remoteTransfers';
import { redactGitSensitiveText } from './GitErrorFormatter';
import { getGitDiagnostic } from './GitProcessFailure';
import type { CredentialEnvironmentFactory, RemoteTransferContext, Runner, StoredPlan } from './remoteTransferModels';
import { lines } from './remoteTransferModels';
import { gitConfigurationEnvironment } from './remoteTransferValidation';
import { pushResult, type PublishedRef } from './remotePushResults';
import { uploadLfsObjects } from './GitLfsTransfers';
import { gitPushProgress } from './GitLfsTransferProgress';

export function assertGroupedCredentialChoices(targets: GitPushTargetDto[], connections: Record<string, string | null>): void {
  for (const name of new Set(targets.filter((target) => target.grouped).map((target) => target.remoteName))) {
    const accounts = new Set(targets.filter((target) => target.remoteName === name).map((target) => connections[target.id]));
    if (accounts.size > 1) throw new NativeMessageError('backend.groupedRemotePush.gitCannotSelectDifferentHostingAccountsWithinGrouped');
  }
}

/** Older Git can still publish a whole named remote, without unsafe endpoint-specific overrides. */
export async function runGroupedRemotePush(
  git: Runner,
  credentials: CredentialEnvironmentFactory | undefined,
  repoPath: string,
  plan: StoredPlan,
  targets: GitPushTargetDto[],
  context: RemoteTransferContext,
  advertised: (target: GitPushTargetDto, refs: PublishedRef[]) => Promise<Map<string, string>>,
): Promise<GitPushTargetResultDto[]> {
  if (plan.dto.force) throw new NativeMessageError('backend.groupedRemotePush.forceLeaseRequiresIsolatedPushURLsUseSeparate');
  assertGroupedCredentialChoices(targets, plan.connections);
  const first = targets[0];
  const connectionId = plan.connections[first.id];
  const refs = plan.dto.branchRefs
    ? plan.refs
    : plan.refs.map((ref) => (ref.destinationRef.startsWith('refs/heads/') ? { ...ref, destinationRef: first.destinationRef } : ref));
  const base = gitConfigurationEnvironment([
    ['push.followTags', 'false'],
    [`remote.${first.remoteName}.mirror`, 'false'],
  ]);
  const scope = await credentials?.({
    connectionId,
    urls: targets.map((target) => target.url).filter((url) => /^https:\/\//i.test(url)),
    lfsUrls: targets.map((target) => target.lfsEndpoint).filter((url): url is string => Boolean(url)),
    signal: context.signal,
    envOverrides: base,
    expectedGeneration: connectionId ? plan.credentialGenerations[connectionId] : undefined,
  });
  let result;
  try {
    context.ensureActive();
    const signal = scope?.signal ? AbortSignal.any([...(context.signal ? [context.signal] : []), scope.signal]) : context.signal;
    const envOverrides = scope?.envOverrides ?? base;
    for (const target of targets) {
      context.ensureActive();
      if (target.lfsEndpoint)
        await uploadLfsObjects(
          repoPath,
          target.remoteName,
          target.lfsEndpoint,
          plan.dto.lfsObjects ?? [],
          git,
          envOverrides,
          signal,
          context.onProgress,
          target.url,
        );
    }
    const actualUrls = new Set(lines(await git.run(repoPath, ['remote', 'get-url', '--push', '--all', first.remoteName], { envOverrides, signal })));
    if (actualUrls.size !== targets.length || targets.some((target) => !actualUrls.has(target.url)))
      throw new NativeMessageError('backend.groupedRemotePush.groupedPushURLListChangedAfterReviewCreate');
    result = await git.runResult(
      repoPath,
      [
        'push',
        '--porcelain',
        '--progress',
        '--no-follow-tags',
        '--recurse-submodules=no',
        '--',
        first.remoteName,
        ...refs.map((ref) => `${ref.sourceOid}:${ref.destinationRef}`),
      ],
      { envOverrides, signal, onOutput: gitPushProgress(first.remoteName, context.onProgress) },
    );
  } finally {
    await scope?.dispose();
  }
  const outcomes: GitPushTargetResultDto[] = [];
  for (const target of targets) {
    context.onProgress?.(nativeMessage('output.groupedRemotePush.verifyingGroupedPushRemoteNameUrl', { remoteName: target.remoteName, url: target.url }));
    try {
      context.ensureActive();
      const actual = await advertised(target, refs);
      const summary = pushResult(target, result);
      const refResults = refs.map((ref) => ({
        ...ref,
        status: actual.get(ref.destinationRef) === ref.sourceOid ? ('up-to-date' as const) : ('unknown' as const),
        message:
          actual.get(ref.destinationRef) === ref.sourceOid
            ? nativeMessage('backend.groupedRemotePush.capturedRevisionPresentOnEndpoint')
            : nativeMessage('backend.groupedRemotePush.publicationCapturedRevisionCouldNotConfirmed'),
      }));
      const confirmed = refResults.every((ref) => ref.status === 'up-to-date');
      outcomes.push({
        ...target,
        status: confirmed ? (result.exitCode === 0 && summary.status !== 'up-to-date' ? 'success' : 'up-to-date') : 'unknown',
        message: confirmed ? nativeMessage('backend.groupedRemotePush.allCapturedRefsWereVerifiedOnGroupedEndpoint') : redactGitSensitiveText(summary.message),
        refResults,
      });
    } catch (error) {
      const gitError = getGitDiagnostic(error);
      outcomes.push({
        ...target,
        ...(gitError && { gitError }),
        status: 'unknown',
        message: redactGitSensitiveText(
          error instanceof Error ? nativeErrorMessage(error) : nativeMessage('output.groupedRemotePush.groupedEndpointPublicationUnknown'),
        ),
      });
    }
  }
  return outcomes;
}
