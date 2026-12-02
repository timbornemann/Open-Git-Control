import { Button } from '@/components/ui/Button';
import { Bug, HelpCircle, Lightbulb } from 'lucide-react';
import { useFeedbackReport } from '@/contexts/FeedbackReportContext';
import { useI18n } from '@/i18n';
import { actionRowClass, hintClass, SettingsSection, type SettingsSectionProps } from './SettingsSectionPrimitives';

export const SettingsFeedbackSection = ({ variant }: SettingsSectionProps) => {
  const { t } = useI18n();
  const feedback = useFeedbackReport();
  const content = (
    <>
      <p className={hintClass(variant)}>{t('ui.settingsFeedbackSection.sendBugsIdeasOrQuestionsDirectlyTo')}</p>
      <div className={`${actionRowClass(variant)} feedback-settings-actions`}>
        <Button icon={<Bug size={13} />} onClick={() => feedback.openManualReport('bug')}>
          {t('ui.settingsFeedbackSection.reportBug')}
        </Button>
        <Button icon={<Lightbulb size={13} />} onClick={() => feedback.openManualReport('feature')}>
          {t('ui.settingsFeedbackSection.suggestIdea')}
        </Button>
        <Button icon={<HelpCircle size={13} />} onClick={() => feedback.openManualReport('question')}>
          {t('ui.settingsFeedbackSection.askQuestion')}
        </Button>
      </div>
      <p className={hintClass(variant)}>
        {feedback.capability?.directSubmissionAvailable
          ? t('ui.settingsFeedbackSection.directReportsAreAvailableThroughTheActive')
          : t('ui.settingsFeedbackSection.withoutAnActiveGitHubComSessionReports')}
      </p>
    </>
  );

  return (
    <SettingsSection group="feedback" variant={variant}>
      {content}
    </SettingsSection>
  );
};
