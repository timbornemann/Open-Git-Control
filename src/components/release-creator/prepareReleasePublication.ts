import type { CatalogTranslateFn } from '@/i18n';
import { hostingClient } from '@/services/hostingClient';
import { awaitRemoteTransfer } from '@/components/hosting/awaitRemoteTransfer';
import { resolveReleasePushTarget } from '@/components/hosting/releasePushTarget';
import type { HostingCreateRelease, HostingReleaseTarget } from '@/types/hostingDtos';
import type { ReleaseSubmissionPhase } from '@/types/releaseNotes';

type Params = {
  input: HostingCreateRelease;
  targetOid: string;
  endpointUrl?: string;
  signal: AbortSignal;
  assertCurrent: () => void;
  setPhase: (phase: ReleaseSubmissionPhase) => void;
  choose: (inspection: HostingReleaseTarget) => Promise<'push' | 'remote'>;
  t: CatalogTranslateFn;
};

/** Publication can continue only after this exact endpoint and captured commit have been checked. */
export async function prepareReleasePublication({ input, targetOid, endpointUrl, signal, assertCurrent, setPhase, choose, t }: Params) {
  let inspection = await hostingClient.request('inspectRelease', input);
  assertCurrent();
  if ((inspection.localSha || inspection.remoteSha) !== targetOid)
    throw new Error(t('ui.prepareReleasePublication.theTargetCommitChangedRefreshReleaseHistory'));
  if (inspection.behind > 0 && inspection.ahead > 0) throw new Error(t('ui.prepareReleasePublication.theBranchesDivergedSynchronizeThemBeforePublication'));
  if (inspection.ahead > 0 || !inspection.remoteSha) {
    if (!inspection.canPush && !inspection.canReleaseRemote)
      throw new Error(inspection.pushBlockedReason || t('ui.prepareReleasePublication.noValidPublicationTarget'));
    setPhase('awaiting-decision');
    const mode = await choose(inspection);
    assertCurrent();
    if (mode === 'push') {
      if (!inspection.canPush || !inspection.localSha || !inspection.targetBranch)
        throw new Error(t('ui.prepareReleasePublication.theInspectedReleaseBranchCannotBePushed'));
      const urls = await resolveReleasePushTarget(input.repoPath, input.remoteName, input.repository, endpointUrl, t);
      assertCurrent();
      setPhase('pushing');
      const batch = await awaitRemoteTransfer(
        {
          repoPath: input.repoPath,
          mode: 'push',
          sourceBranch: inspection.targetBranch,
          destinationBranch: inspection.targetBranch,
          expectedSourceOid: inspection.localSha,
          constrainedRemoteNames: [input.remoteName],
          constrainedTargetUrls: urls,
          tagNames: [],
        },
        signal,
        t,
      );
      assertCurrent();
      if (batch.sourceOid !== inspection.localSha) throw new Error(t('ui.prepareReleasePublication.thePublicationTransferUsedADifferentCommit'));
      setPhase('checking');
      inspection = await hostingClient.request('inspectRelease', input);
      assertCurrent();
      if (inspection.remoteSha !== batch.sourceOid || inspection.localSha !== batch.sourceOid || inspection.ahead || inspection.behind)
        throw new Error(t('ui.prepareReleasePublication.thePublicationRevisionChangedInspectItAgain'));
    }
  }
  if (!inspection.canReleaseRemote) throw new Error(t('ui.prepareReleasePublication.theTargetCommitIsNotPublishedOn'));
  return inspection;
}
