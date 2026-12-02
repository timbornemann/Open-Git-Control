import type { RefObject } from 'react';
import { Bug, HelpCircle, Lightbulb } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useI18n } from '@/i18n';
import { FEEDBACK_DIAGNOSTICS_MAX, FEEDBACK_REPORT_AREAS, FEEDBACK_TEXT_MAX, FEEDBACK_TITLE_MAX, type FeedbackReportAreaDto } from '@/types/feedbackDtos';
import type { FeedbackReportDraft } from './useFeedbackReportDraft';

const areaLabels: Record<FeedbackReportAreaDto, string> = {
  'Repository workspace': 'ui.feedbackAreas.repositoryWorkspace',
  'Commit graph': 'ui.feedbackAreas.commitGraph',
  'Staging and commits': 'ui.feedbackAreas.stagingAndCommits',
  'Diff viewer': 'ui.feedbackAreas.diffViewer',
  'Conflict resolver': 'ui.feedbackAreas.conflictResolver',
  'GitHub integration': 'ui.feedbackAreas.githubIntegration',
  'Release creator': 'ui.feedbackAreas.releaseCreator',
  'Project planning': 'ui.feedbackAreas.projectPlanning',
  Settings: 'ui.feedbackAreas.settings',
  'Packaging and auto-update': 'ui.feedbackAreas.packagingAndAutoUpdate',
  Other: 'ui.feedbackAreas.other',
};

type Props = { draft: FeedbackReportDraft; disabled: boolean; initialFocusRef: RefObject<HTMLTextAreaElement> };

export function FeedbackReportFields({ draft, disabled, initialFocusRef }: Props) {
  const { t } = useI18n();
  const message =
    draft.category === 'bug'
      ? {
          label: t('ui.feedbackReportFields.whatHappened'),
          placeholder: t('ui.feedbackReportFields.describeTheBugIfPossibleMentionWhat'),
        }
      : draft.category === 'feature'
        ? {
            label: t('ui.feedbackReportFields.yourIdea'),
            placeholder: t('ui.feedbackReportFields.whatWouldYouLikeToSeeOr'),
          }
        : {
            label: t('ui.feedbackReportFields.yourQuestion'),
            placeholder: t('ui.feedbackReportFields.whatWouldYouLikeToKnowIf'),
          };
  const extra = (field: keyof typeof draft.details, label: string) => (
    <ReportTextarea key={field} label={label} value={draft.details[field]} onChange={(value) => draft.changeDetail(field, value)} disabled={disabled} />
  );

  return (
    <div className="feedback-report-form">
      <SegmentedControl
        ariaLabel={t('ui.feedbackReportFields.reportType')}
        value={draft.category}
        onChange={draft.setCategory}
        disabled={disabled}
        options={[
          {
            value: 'bug',
            label: (
              <>
                <Bug size={14} aria-hidden="true" />
                {t('ui.feedbackReportFields.bug')}
              </>
            ),
          },
          {
            value: 'feature',
            label: (
              <>
                <Lightbulb size={14} aria-hidden="true" />
                {t('ui.feedbackReportFields.idea')}
              </>
            ),
          },
          {
            value: 'question',
            label: (
              <>
                <HelpCircle size={14} aria-hidden="true" />
                {t('ui.feedbackReportFields.question')}
              </>
            ),
          },
        ]}
      />
      <label className="dialog-field feedback-report-message">
        <span>{message.label}</span>
        <textarea
          ref={initialFocusRef}
          rows={6}
          maxLength={FEEDBACK_TEXT_MAX}
          required
          value={draft.message}
          disabled={disabled}
          placeholder={message.placeholder}
          onChange={(event) => draft.setMessage(event.target.value)}
          aria-describedby="feedback-report-message-help"
        />
      </label>
      <p className="feedback-report-hint" id="feedback-report-message-help">
        {t('ui.feedbackReportFields.oneTextIsEnoughTheTitleIs')}
      </p>
      <details className="feedback-report-details">
        <summary>{t('ui.feedbackReportFields.moreDetailsOptional')}</summary>
        <div className="feedback-report-extra-fields">
          <label className="dialog-field">
            <span>{t('ui.feedbackReportFields.customTitle')}</span>
            <input
              value={draft.details.title}
              maxLength={FEEDBACK_TITLE_MAX}
              disabled={disabled}
              placeholder={t('ui.feedbackReportFields.automaticallyTakenFromTheFirstLine')}
              onChange={(event) => draft.changeDetail('title', event.target.value)}
            />
          </label>
          <label className="dialog-field">
            <span>{t('ui.feedbackReportFields.affectedArea')}</span>
            <select value={draft.area} disabled={disabled} onChange={(event) => draft.setArea(event.target.value as FeedbackReportAreaDto)}>
              {FEEDBACK_REPORT_AREAS.map((option) => (
                <option key={option} value={option}>
                  {t(areaLabels[option])}
                </option>
              ))}
            </select>
          </label>
          {draft.category === 'bug' && (
            <>
              {extra('steps', t('ui.feedbackReportFields.stepsToReproduce'))}
              {extra('expected', t('ui.feedbackReportFields.expectedBehavior'))}
            </>
          )}
          {draft.category === 'feature' && (
            <>
              {extra('desiredWorkflow', t('ui.feedbackReportFields.desiredWorkflow'))}
              {extra('proposal', t('ui.feedbackReportFields.proposedSolution'))}
              {extra('value', t('ui.feedbackReportFields.userValue'))}
            </>
          )}
          {draft.category === 'question' && (
            <>
              {extra('context', t('ui.feedbackReportFields.context'))}
              {extra('tried', t('ui.feedbackReportFields.alreadyTried'))}
            </>
          )}
        </div>
      </details>
      {draft.category === 'bug' && (
        <div className="feedback-report-diagnostics">
          <label className="feedback-report-diagnostics-toggle">
            <input
              type="checkbox"
              checked={draft.includeDiagnostics}
              disabled={disabled}
              onChange={(event) => draft.setIncludeDiagnostics(event.target.checked)}
            />
            {t('ui.feedbackReportFields.attachDiagnostics')}
          </label>
          {draft.includeDiagnostics && (
            <>
              <p className="feedback-report-hint">{t('ui.feedbackReportFields.mayContainLocalPathsAndRepositoryNames')}</p>
              {draft.diagnostics.status === 'loading' && (
                <p className="feedback-report-hint" role="status">
                  {t('ui.feedbackReportFields.loadingDiagnostics')}
                </p>
              )}
              {draft.diagnostics.status === 'error' && (
                <>
                  <p className="feedback-report-error" role="alert">
                    {draft.diagnostics.error}
                  </p>
                  <div className="feedback-report-diagnostics-actions">
                    <Button size="xs" variant="ghost" onClick={draft.diagnostics.retry} disabled={disabled}>
                      {t('ui.feedbackReportFields.retry')}
                    </Button>
                    <Button size="xs" variant="ghost" onClick={() => draft.setIncludeDiagnostics(false)} disabled={disabled}>
                      {t('ui.feedbackReportFields.continueWithoutDiagnostics')}
                    </Button>
                  </div>
                </>
              )}
              {draft.diagnostics.status === 'ready' && (
                <details className="feedback-report-details">
                  <summary>{t('ui.feedbackReportFields.viewAndEditDiagnostics')}</summary>
                  <ReportTextarea
                    label={t('ui.feedbackReportFields.diagnosticsReport')}
                    value={draft.diagnostics.value}
                    onChange={draft.diagnostics.edit}
                    rows={8}
                    maxLength={FEEDBACK_DIAGNOSTICS_MAX}
                    disabled={disabled}
                  />
                </details>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ReportTextarea({
  label,
  value,
  onChange,
  disabled,
  rows = 3,
  maxLength = FEEDBACK_TEXT_MAX,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  rows?: number;
  maxLength?: number;
}) {
  return (
    <label className="dialog-field">
      <span>{label}</span>
      <textarea rows={rows} maxLength={maxLength} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
