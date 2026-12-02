import type { ReleaseSubmissionPhase } from '@/types/releaseNotes';
import { useI18n } from '@/i18n';

export function ReleaseSubmitLabel({ submitting, phase, label }: { submitting: boolean; phase?: ReleaseSubmissionPhase; label?: string }) {
  const { t } = useI18n();
  if (!submitting) return <>{label || t('ui.releaseSubmitLabel.createRelease')}</>;
  const labels: Record<ReleaseSubmissionPhase, string> = {
    idle: t('ui.releaseSubmitLabel.creatingRelease'),
    checking: t('ui.releaseSubmitLabel.checkingReleaseTarget'),
    'awaiting-decision': t('ui.releaseSubmitLabel.awaitingDecision'),
    pushing: t('ui.releaseSubmitLabel.pushingCommits'),
    creating: t('ui.releaseSubmitLabel.creatingRelease'),
    uploading: t('ui.releaseSubmitLabel.uploadingFiles'),
    'syncing-tag': t('ui.releaseSubmitLabel.creatingLocalReleaseTag'),
    refreshing: t('ui.releaseSubmitLabel.refreshingReleaseData'),
  };
  return <span role="status">{labels[phase || 'creating']}</span>;
}
