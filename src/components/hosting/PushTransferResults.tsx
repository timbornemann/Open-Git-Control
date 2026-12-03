import { Settings2 } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext, DialogMessage } from '@/components/DialogSections';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TechnicalDetails } from '@/components/ui/TechnicalDetails';
import { hostingResultLabel } from './hostingLabels';
import { useI18n } from '@/i18n';
import { redactGitCredentials } from '@/shared/git/redaction';
import { GitFailureMessage } from '@/components/ui/GitFailureMessage';
import { pushFailureDetails, transferFailureContext } from './transferFailureContext';
import type { RemoteTransferState } from './remoteTransferState';

const completed = (status: string) => status === 'success' || status === 'up-to-date';

export function PushTransferResults({
  state,
  onClose,
  reviewRetry,
  openConfiguration,
}: {
  state: RemoteTransferState;
  onClose: () => void;
  reviewRetry: () => void;
  openConfiguration: () => void;
}) {
  const { t } = useI18n();
  const { batch, busy, error, plan, scan } = state;
  if (!batch) return null;
  const completedCount = batch.targets.filter((target) => completed(target.status)).length;
  const showRetry = batch.state !== 'success' && batch.targets.some((target) => !target.grouped && !completed(target.status));
  return (
    <DialogFrame
      open
      title={t('ui.pushTransferResults.pushResult')}
      className="dialog-decision"
      onClose={onClose}
      closeOnBackdrop={false}
      cancelLabel={t('ui.common.close')}
      focusCancel
      onConfirm={showRetry ? reviewRetry : undefined}
      confirmLabel={t('ui.pushTransferResults.retryUnsuccessfulTargetsOnly')}
      confirmDisabled={busy || !plan}
    >
      <div className="remote-transfer-result-summary">
        <StatusBadge tone={batch.state === 'success' ? 'success' : batch.state === 'failed' ? 'danger' : 'warning'}>
          {hostingResultLabel(batch.state, t)}
        </StatusBadge>
        {batch.targets.length > 0 && (
          <p className="dialog-message">
            {t('ui.useRemoteTransferNotifications.completedOfTargetsCountTargetsCompleted', {
              completed: completedCount,
              targetsCount: batch.targets.length,
            })}
          </p>
        )}
      </div>
      <DialogContext items={[{ label: t('ui.common.repository'), value: batch.repoPath }]} />
      {batch.targets.length > 0 && (
        <section>
          <div className="dialog-decision-section-heading">
            <h4>{t('ui.pushTransferReview.pushTargets')}</h4>
          </div>
          <ul className="remote-transfer-results">
            {batch.targets.map((target) => {
              const failed = ['failed', 'rejected', 'unknown'].includes(target.status);
              const failureDetails = failed ? pushFailureDetails(target, t) : '';
              const details = [
                target.message,
                ...(target.refResults?.map((ref) => `${ref.destinationRef} · ${hostingResultLabel(ref.status, t)}\n${ref.message}`) ?? []),
              ];
              return (
                <li className="remote-transfer-result" key={target.id}>
                  <div className="remote-transfer-result-heading">
                    <strong>{target.remoteName}</strong>
                    <StatusBadge tone={completed(target.status) ? 'success' : failed ? 'danger' : 'neutral'}>
                      {hostingResultLabel(target.status, t)}
                    </StatusBadge>
                  </div>
                  <code>{redactGitCredentials(target.url)}</code>
                  {failed ? (
                    <GitFailureMessage
                      message={failureDetails}
                      gitError={target.gitError}
                      technicalDetails={target.gitError ? failureDetails : undefined}
                      context={transferFailureContext(state, target)}
                    />
                  ) : (
                    <TechnicalDetails>{[...new Set(details.filter(Boolean))].join('\n\n')}</TechnicalDetails>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {batch.targets.some((target) => target.grouped && !completed(target.status)) && (
        <DialogMessage>{t('ui.pushTransferResults.useSeparateRemotesForUnsuccessfulGroupedEndpoints')}</DialogMessage>
      )}
      {scan?.pushScope?.fallbackReasons.length ? <TechnicalDetails>{scan.notes.join('\n')}</TechnicalDetails> : null}
      {error && <GitFailureMessage message={error} gitError={state.gitError} context={transferFailureContext(state)} />}
      <div className="hosting-header-actions">
        <Button variant="ghost" icon={<Settings2 size={13} aria-hidden="true" />} onClick={openConfiguration}>
          {t('ui.remoteTransferPanel.openRemoteConfiguration')}
        </Button>
      </div>
    </DialogFrame>
  );
}
