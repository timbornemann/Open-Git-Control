import { hostingResultLabel } from './hostingLabels';
import { useI18n } from '@/i18n';
import type { GitPushBatchDto, RemotePreferences } from '@/types/remoteTransfers';
import type { SecretScanResultDto } from '@/types/gitDtos';
import { GitFailureMessage } from '@/components/ui/GitFailureMessage';
import { pushFailureDetails } from './transferFailureContext';

export function PushTransferResults({
  batch,
  busy,
  canRetry,
  reviewRetry,
  scan,
  preferences,
}: {
  batch: GitPushBatchDto;
  busy: boolean;
  canRetry: boolean;
  reviewRetry: () => void;
  scan?: SecretScanResultDto | null;
  preferences?: RemotePreferences;
}) {
  const { t } = useI18n();
  return (
    <div className="hosting-card">
      <strong>{t('ui.pushTransferResults.resultState', { state: hostingResultLabel(batch.state, t) })}</strong>
      {scan?.pushScope?.fallbackReasons.length ? (
        <details>
          <summary>{t('ui.pushTransferResults.checkDetails')}</summary>
          {scan.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
      ) : null}
      {batch.targets.map((target) => {
        const failed = ['failed', 'rejected', 'unknown'].includes(target.status);
        const binding = preferences?.bindings?.find((item) => item.remoteName === target.remoteName && item.url === target.url);
        return (
          <div key={target.id}>
            <p>{t('ui.common.labelValue', { label: target.remoteName, value: hostingResultLabel(target.status, t) })}</p>
            <small>{target.url}</small>
            {failed ? (
              <GitFailureMessage
                message={pushFailureDetails(target)}
                context={{
                  repoPath: batch.repoPath,
                  remote: target.remoteName,
                  url: target.url,
                  connectionId: binding?.credentialMode === 'system' ? null : (binding?.repository?.connectionId ?? null),
                }}
              />
            ) : (
              <small>{target.message}</small>
            )}
            {!failed &&
              target.refResults?.map((ref) => (
                <small key={ref.destinationRef}>
                  {t('ui.common.labelValue', { label: ref.destinationRef, value: hostingResultLabel(ref.status, t) })} · {ref.message}
                </small>
              ))}
          </div>
        );
      })}
      {batch.targets.some((target) => target.grouped && !['success', 'up-to-date'].includes(target.status)) && (
        <p>{t('ui.pushTransferResults.useSeparateRemotesForUnsuccessfulGroupedEndpoints')}</p>
      )}
      {batch.state !== 'success' && batch.targets.some((target) => !target.grouped && !['success', 'up-to-date'].includes(target.status)) && (
        <button disabled={busy || !canRetry} onClick={reviewRetry}>
          {t('ui.pushTransferResults.retryUnsuccessfulTargetsOnly')}
        </button>
      )}
    </div>
  );
}
