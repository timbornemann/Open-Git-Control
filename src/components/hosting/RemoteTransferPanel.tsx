import { useI18n } from '@/i18n';
import type { RemoteTransferState } from './remoteTransferState';
import { PushTransferReview } from './PushTransferReview';
import { PullTransferRecovery } from './PullTransferRecovery';
import { GitFailureMessage } from '@/components/ui/GitFailureMessage';
import { transferFailureContext } from './transferFailureContext';
import { Button } from '@/components/ui/Button';
import { Settings2 } from 'lucide-react';

export type TransferMode = 'remotes' | 'push' | 'pull' | 'fetch';
export function RemoteTransferPanel({
  state,
  approve,
  retryScan,
  allowlistAndRescan,
  openAllowlist,
  retryPull,
  switchPullToDefault,
  openWorkspace,
  openConfiguration,
}: {
  state: RemoteTransferState;
  approve: () => void;
  retryScan: () => void;
  allowlistAndRescan?: () => void;
  openAllowlist?: () => void;
  retryPull: () => void;
  switchPullToDefault: () => void;
  openWorkspace: () => void;
  openConfiguration: () => void;
}) {
  const { t } = useI18n();
  const reviewingPull = state.phase === 'result' && Boolean(state.failedPull);
  return (
    <section className="hosting-transfers">
      <small>{state.intent?.repoPath}</small>
      {state.phase === 'review' && state.plan && state.scan && (
        <PushTransferReview
          plan={state.plan}
          batch={state.batch}
          scan={state.scan}
          reviewingRetry={state.retrying}
          force={Boolean(state.intent?.force)}
          busy={state.busy}
          executePush={approve}
          retryScan={retryScan}
          allowlistAndRescan={allowlistAndRescan}
          openAllowlist={openAllowlist}
        />
      )}
      {state.phase === 'result' && state.failedPull && (
        <PullTransferRecovery
          failedPull={state.failedPull}
          busy={state.busy}
          retry={retryPull}
          openWorkspace={openWorkspace}
          recovery={state.pullRecovery}
          switchToDefault={switchPullToDefault}
        />
      )}
      {state.error && <GitFailureMessage message={state.error} gitError={state.gitError} context={transferFailureContext(state)} detailsOnly={reviewingPull} />}
      <Button className="transfer-configuration" variant="ghost" icon={<Settings2 size={13} aria-hidden="true" />} onClick={openConfiguration}>
        {t('ui.remoteTransferPanel.openRemoteConfiguration')}
      </Button>
    </section>
  );
}
