import { ListFilter, Settings2 } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext, DialogImpact, DialogMessage } from '@/components/DialogSections';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import { TechnicalDetails } from '@/components/ui/TechnicalDetails';
import { redactGitCredentials } from '@/shared/git/redaction';
import type { GitPushPlanDto, GitPushBatchDto } from '@/types/remoteTransfers';
import type { SecretScanResultDto } from '@/types/gitDtos';
import { PushSecretScanReview } from './PushSecretScanReview';

type PushReviewState = {
  plan: GitPushPlanDto;
  batch: GitPushBatchDto | null;
  scan: SecretScanResultDto | null;
  reviewingRetry: boolean;
  busy: boolean;
};

function reviewedPushTargets(plan: GitPushPlanDto, batch: GitPushBatchDto | null, reviewingRetry: boolean) {
  return plan.targets.filter(
    (target) =>
      !reviewingRetry || (!target.grouped && batch?.targets.some((result) => result.id === target.id && !['success', 'up-to-date'].includes(result.status))),
  );
}

export function ForcePushTransferDialog({
  plan,
  batch,
  scan,
  reviewingRetry,
  busy,
  onClose,
  executePush,
  retryScan,
  openAllowlist,
  openConfiguration,
}: PushReviewState & {
  onClose: () => void;
  executePush: () => void;
  retryScan: () => void;
  openAllowlist: () => void;
  openConfiguration: () => void;
}) {
  const { t } = useI18n();
  const targets = reviewedPushTargets(plan, batch, reviewingRetry);
  const incomplete = scan?.historyScanIncomplete === true;
  const contextItems = [
    { label: t('ui.forcePushReview.repository'), value: plan.repoPath },
    { label: t('ui.pushTransferReview.sourceBranch'), value: `${plan.sourceBranch ?? plan.branch} · ${plan.sourceOid.slice(0, 12)}` },
    ...targets.map((target) => ({
      label: t('ui.forcePushReview.target'),
      value: `${target.remoteName} → ${target.destinationRef.replace(/^refs\/heads\//, '')}\n${redactGitCredentials(target.url)}`,
    })),
    ...(plan.tagNames.length ? [{ label: t('ui.forcePushReview.tags'), value: plan.tagNames.join(', ') }] : []),
  ];
  const leases = targets
    .filter((target) => target.leaseOid !== undefined)
    .map((target) => {
      const expected = t('ui.common.labelValue', {
        label: t('ui.forcePushReview.expectedRevision'),
        value: target.leaseOid ?? t('ui.forcePushReview.targetDoesNotExist'),
      });
      return `${target.remoteName} → ${target.destinationRef} (${target.url})\n${expected}`;
    });

  return (
    <DialogFrame
      open
      title={t('ui.forcePushReview.title')}
      className="dialog-decision"
      focusCancel
      closeOnBackdrop={false}
      onClose={onClose}
      onConfirm={executePush}
      confirmLabel={t('ui.forcePushReview.run')}
      confirmVariant="danger"
      confirmDisabled={busy || incomplete}
      onSecondaryAction={incomplete ? retryScan : undefined}
      secondaryActionLabel={t('ui.pushTransferReview.retryCheck')}
      secondaryActionDisabled={busy}
    >
      <DialogMessage danger>{t('ui.forcePushReview.leaseCheck')}</DialogMessage>
      <DialogContext items={contextItems} />
      <DialogImpact irreversible consequences={t('ui.forcePushReview.historyCanBeRewritten')} />
      {incomplete && (
        <p className="hosting-error" role="alert">
          {t('ui.pushSecretScanReview.theFullPushHistoryMustBeChecked')}
        </p>
      )}
      <TechnicalDetails>{[...leases, ...(scan?.notes ?? [])].join('\n\n')}</TechnicalDetails>
      <div className="hosting-header-actions">
        <Button variant="ghost" icon={<ListFilter size={13} aria-hidden="true" />} disabled={busy} onClick={openAllowlist}>
          {t('ui.pushTransferReview.editAllowlist')}
        </Button>
        <Button variant="ghost" icon={<Settings2 size={13} aria-hidden="true" />} onClick={openConfiguration}>
          {t('ui.remoteTransferPanel.openRemoteConfiguration')}
        </Button>
      </div>
    </DialogFrame>
  );
}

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
}: PushReviewState & {
  force: boolean;
  executePush: (approve?: boolean) => void;
  retryScan: () => void;
  allowlistAndRescan?: () => void;
  openAllowlist?: () => void;
}) {
  const { t } = useI18n();
  const reviewedTargets = reviewedPushTargets(plan, batch, reviewingRetry);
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
        {t('ui.pushTransferReview.pushToTheseTargets')}
      </button>
    </div>
  );
}
