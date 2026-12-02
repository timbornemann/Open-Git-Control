import { useRef } from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';
import type { FeedbackReportAreaDto, FeedbackReportCategoryDto } from '@/types/feedbackDtos';
import { FeedbackReportFields } from './FeedbackReportFields';
import { FeedbackReportReview } from './FeedbackReportReview';
import { useFeedbackReportDraft } from './useFeedbackReportDraft';
import { useFeedbackReportDelivery } from './useFeedbackReportDelivery';
import './feedbackReport.css';

export type FeedbackDialogRequest = {
  category: FeedbackReportCategoryDto;
  source: 'settings' | 'error-toast';
  area?: FeedbackReportAreaDto;
  errorMessage?: string;
  toastId?: number;
};

type Props = {
  request: FeedbackDialogRequest;
  onClose: () => void;
  onReported: (toastId: number | undefined, issue: { issueNumber: number; htmlUrl: string }) => void;
};

export function FeedbackReportDialog({ request, onClose, onReported }: Props) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const draft = useFeedbackReportDraft(request);
  const delivery = useFeedbackReportDelivery((issue) => onReported(request.toastId, issue));
  const error = delivery.error && (
    <p className="feedback-report-error" role="alert">
      {delivery.error}
    </p>
  );
  if (delivery.result)
    return (
      <DialogFrame
        key="result"
        open
        title={t('ui.feedbackReportDialog.reportCreated')}
        onClose={onClose}
        onConfirm={() => void delivery.openCreatedIssue()}
        confirmDisabled={delivery.busy}
        confirmLabel={t('ui.feedbackReportDialog.openIssueIssueNumber', { issueNumber: delivery.result.issueNumber })}
        cancelLabel={t('ui.common.close')}
      >
        <p className="dialog-message">{t('ui.feedbackReportDialog.theGitHubIssueWasCreatedSuccessfully')}</p>
        {error}
      </DialogFrame>
    );

  if (delivery.fallbackOpened)
    return (
      <DialogFrame
        key="opened"
        open
        title={t('ui.feedbackReportDialog.gitHubFormOpened')}
        onClose={onClose}
        onConfirm={onClose}
        confirmLabel={t('ui.feedbackReportDialog.done')}
        cancelLabel={t('ui.common.close')}
      >
        <p className="dialog-message">{t('ui.feedbackReportDialog.thePrefilledFormWasOpenedInYour')}</p>
      </DialogFrame>
    );

  if (delivery.review)
    return (
      <DialogFrame
        key={`review-${delivery.review.preview.delivery}`}
        open
        title={t('ui.feedbackReportDialog.reviewReport')}
        onClose={delivery.back}
        cancelDisabled={delivery.busy}
        onConfirm={() => void delivery.submit()}
        confirmDisabled={delivery.busy}
        cancelLabel={t('ui.feedbackReportDialog.backToEditing')}
        closeOnBackdrop={false}
        confirmLabel={
          delivery.busy
            ? t('ui.feedbackReportDialog.submitting')
            : delivery.review.preview.delivery === 'browser'
              ? t('ui.feedbackReportDialog.continueInBrowser')
              : t('ui.feedbackReportDialog.submitToGitHub')
        }
      >
        {error}
        <FeedbackReportReview preview={delivery.review.preview} />
      </DialogFrame>
    );

  const review = () => {
    if (draft.valid) void delivery.prepare(draft.input());
  };
  return (
    <DialogFrame
      key="compose"
      open
      title={t('ui.feedbackReportDialog.feedbackIssueReport')}
      onClose={delivery.busy ? () => {} : onClose}
      cancelDisabled={delivery.busy}
      onConfirm={review}
      onEnter={review}
      confirmLabel={delivery.busy ? t('ui.feedbackReportDialog.preparingReview') : t('ui.feedbackReportDialog.reviewReport')}
      confirmDisabled={!draft.valid || delivery.busy}
      cancelLabel={t('ui.common.cancel')}
      closeOnBackdrop={false}
      initialFocusRef={inputRef}
    >
      <FeedbackReportFields draft={draft} disabled={delivery.busy} initialFocusRef={inputRef} />
      {error}
    </DialogFrame>
  );
}
