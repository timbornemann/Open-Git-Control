import { useI18n } from '@/i18n';
import { activePlannerBranch, plannerWorkReferenceKey } from '@/shared/plannerWork';
import type { PlannerItem } from '@/types/projectPlanner';
import type { PlannerWorkDetails } from '@/types/plannerWork';

export function PlannerWorkPhaseLabel({ item, details }: { item: PlannerItem; details?: PlannerWorkDetails }) {
  const { t } = useI18n();
  const branch = activePlannerBranch(item);
  if (!branch) return <>{t('ui.plannerWorkPhaseLabel.readyToStart')}</>;
  if (branch.completedBy) return <>{t('ui.plannerWorkPhaseLabel.completedByAPrMerge')}</>;
  const references = item.references?.pullRequests.filter((entry) => entry.workflowId === branch.id) || [];
  if (!references.length) return <>{t('ui.plannerWorkPhaseLabel.workInProgress')}</>;
  const requests = references.map((ref) => details?.requests.find((entry) => plannerWorkReferenceKey(entry) === plannerWorkReferenceKey(ref)));
  if (requests.some((entry) => entry?.state === 'open')) return <>{t('ui.plannerWorkPhaseLabel.prOpenReadyForReview')}</>;
  if (requests.some((entry) => entry?.state === 'merged'))
    return <>{branch.automationPaused ? t('ui.plannerWorkPhaseLabel.prMergedAutomationPaused') : t('ui.plannerWorkPhaseLabel.prMergedCheckCompletion')}</>;
  if (requests.every((entry) => entry?.state === 'closed')) return <>{t('ui.plannerWorkPhaseLabel.prClosedNotMerged')}</>;
  return <>{t('ui.plannerWorkPhaseLabel.prLinkedCheckStateUnknown')}</>;
}
