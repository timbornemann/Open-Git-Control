import { useI18n } from '@/i18n';
import { activePlannerBranch } from '@/shared/plannerWork';
import type { PlannerItem } from '@/types/projectPlanner';
import type { PlannerWorkDetails } from '@/types/plannerWork';

export function PlannerWorkCompletion({ item, details, busy, onResume }: { item: PlannerItem; details?: PlannerWorkDetails; busy: boolean; onResume(): void }) {
  const { t } = useI18n();
  const branch = activePlannerBranch(item);
  if (!branch || branch.completedBy) return null;
  const reasons = {
    'new-work': t('ui.plannerWorkCompletion.thePrIsMergedTheTaskBranch'),
    'incomplete-history': t('ui.plannerWorkCompletion.thePrIsMergedIncompleteLocalHistory'),
    ambiguous: t('ui.plannerWorkCompletion.multipleMergedPrsAreLinkedReviewThe'),
    'already-processed': t('ui.plannerWorkCompletion.thisPrMergeHasAlreadyBeenProcessed'),
  };
  const reason = details?.completion && details.completion in reasons ? reasons[details.completion as keyof typeof reasons] : undefined;
  return (
    <>
      {branch.automationPaused && (
        <div className="planner-work-notice" role="status">
          <p>
            {details?.completion === 'ready'
              ? t('ui.plannerWorkCompletion.prMergeConfirmedResumePausedStatusAutomation')
              : t('ui.plannerWorkCompletion.statusAutomationIsPausedTheTaskWill')}
          </p>
          <button type="button" className="planner-btn planner-btn-primary" disabled={busy || !details?.revision} onClick={onResume}>
            {details?.completion === 'ready'
              ? t('ui.plannerWorkCompletion.resumeAutomationAndCheckCompletion')
              : t('ui.plannerWorkCompletion.resumeAutomation')}
          </button>
        </div>
      )}
      {reason && (
        <p className="planner-work-notice" role="status">
          {reason}
        </p>
      )}
    </>
  );
}
