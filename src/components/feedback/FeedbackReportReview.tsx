import { useMemo } from 'react';
import { useI18n } from '@/i18n';
import type { FeedbackReportPreviewDto } from '@/types/feedbackDtos';
import { renderMarkdownToSanitizedHtml } from '@/utils/markdownPreview';
import { useMarkdownPreviewNavigation } from '@/components/ui/markdownPreviewNavigation';
import '@/styles/markdown-preview.css';

export function FeedbackReportReview({ preview }: { preview: FeedbackReportPreviewDto }) {
  const { t } = useI18n();
  const handleMarkdownPreviewClick = useMarkdownPreviewNavigation();
  const html = useMemo(
    () => renderMarkdownToSanitizedHtml(preview.body, { dataUrls: {}, missingLabel: t('ui.feedbackReportReview.image') }),
    [preview.body, t],
  );
  return (
    <div className="feedback-report-review">
      <p className="feedback-report-hint">{t('ui.feedbackReportReview.thisReportWillBePublishedAsA')}</p>
      <div className="feedback-report-destination" onClick={handleMarkdownPreviewClick}>
        <span>{t('ui.feedbackReportReview.destination')}</span>
        <a href={`${preview.repositoryUrl}/issues`}>timbornemann/Open-Git-Control</a>
      </div>
      <div className="feedback-report-review-title">
        <span>{t('ui.feedbackReportReview.title')}</span>
        <strong>{preview.title}</strong>
      </div>
      <p className="feedback-report-hint">
        {preview.delivery === 'browser'
          ? t('ui.feedbackReportReview.continueInThePrefilledGitHubFormDiagnostics')
          : preview.diagnosticsIncluded
            ? t('ui.feedbackReportReview.diagnosticsIncludedTheCompleteDataIsShown')
            : t('ui.feedbackReportReview.noDiagnosticsAttached')}
      </p>
      {preview.truncated && (
        <p className="feedback-report-notice" role="status">
          {t('ui.feedbackReportReview.someDetailsWereShortenedToFitThe')}
        </p>
      )}
      <article
        className="feedback-report-preview markdown-preview-content"
        aria-label={t('ui.feedbackReportReview.completeReportContent')}
        onClick={handleMarkdownPreviewClick}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
