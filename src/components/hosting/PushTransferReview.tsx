import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import type { GitPushPlanDto, GitPushBatchDto } from '@/types/remoteTransfers';
import type { SecretScanResultDto } from '@/types/gitDtos';
import { PushSecretScanReview } from './PushSecretScanReview';

export function PushTransferReview({
  plan,
  batch,
  scan,
  reviewingRetry,
  force,
  busy,
  executePush,
  retryScan,
  allowlistAndRescan,
  openAllowlist,
}: {
  plan: GitPushPlanDto;
  batch: GitPushBatchDto | null;
  scan: SecretScanResultDto | null;
  reviewingRetry: boolean;
  force: boolean;
  busy: boolean;
  executePush: (approve?: boolean) => void;
  retryScan: () => void;
  allowlistAndRescan?: () => void;
  openAllowlist?: () => void;
}) {
  const { t } = useI18n();
  const reviewedTargets = plan.targets.filter(
    (target) =>
      !reviewingRetry || (!target.grouped && batch?.targets.some((result) => result.id === target.id && !['success', 'up-to-date'].includes(result.status))),
  );
  const planDetails = (
    <>
      <strong>{reviewingRetry ? t('ui.pushTransferReview.reviewedRetry') : t('ui.pushTransferReview.reviewedPushPlan')}</strong>
      <p>
        <RichMessage messageKey="ui.common.labelValue" values={{ label: t('ui.pushTransferReview.sourceBranch'), value: <strong>{plan.branch}</strong> }} /> ·{' '}
        <code title={plan.sourceOid}>{plan.sourceOid.slice(0, 12)}</code>
      </p>
      {reviewedTargets.map((target) => (
        <p key={target.id}>
          {target.remoteName} → {target.destinationRef}
          <small>{target.url}</small>
        </p>
      ))}
      {plan.targets.some((target) => target.grouped) && <p>{t('ui.pushTransferReview.thisGitCannotAddressIndividualPushUrls')}</p>}
    </>
  );
  if (scan?.findings.length) {
    return (
      <PushSecretScanReview
        scan={scan}
        force={force}
        busy={busy}
        reviewingRetry={reviewingRetry}
        executePush={executePush}
        retryScan={retryScan}
        allowlistAndRescan={allowlistAndRescan}
        openAllowlist={openAllowlist}
      >
        <details className="push-secret-review__plan">
          <summary tabIndex={0}>
            {t('ui.pushTransferReview.targetBranches', {
              branch: plan.branch,
              remotes: [...new Set(reviewedTargets.map((target) => target.remoteName))].join(', '),
            })}
          </summary>
          <div className="hosting-card">{planDetails}</div>
        </details>
      </PushSecretScanReview>
    );
  }
  return (
    <div className="hosting-card">
      {planDetails}
      {openAllowlist && (
        <button disabled={busy} onClick={openAllowlist}>
          {t('ui.pushTransferReview.editAllowlist')}
        </button>
      )}
      {scan?.historyScanIncomplete && (
        <p className="hosting-error" role="alert">
          {t('ui.pushTransferReview.thePushHistoryCouldNotBeFully')}
        </p>
      )}
      {scan?.notes.length ? (
        <details>
          <summary>{t('ui.pushTransferReview.checkDetails')}</summary>
          {scan.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
      ) : null}
      {scan?.historyScanIncomplete && (
        <button disabled={busy} onClick={retryScan}>
          {t('ui.pushTransferReview.retryCheck')}
        </button>
      )}
      <button disabled={busy || scan?.historyScanIncomplete === true} onClick={() => executePush(Boolean(scan?.findings.length))}>
        {force ? t('ui.pushTransferReview.confirmForceWithLease') : t('ui.pushTransferReview.pushToTheseTargets')}
      </button>
    </div>
  );
}
