import { Check } from 'lucide-react';
import { useI18n } from '@/i18n';
import { activePlannerBranch } from '@/shared/plannerWork';
import type { PlannerItem } from '@/types/projectPlanner';

export function PlannerWorkProgress({ item, phase: explicitPhase }: { item: PlannerItem; phase?: number }) {
  const { t } = useI18n();
  const branch = activePlannerBranch(item);
  const linked = item.references?.pullRequests.some((reference) => reference.workflowId === branch?.id);
  const phase = explicitPhase ?? (branch?.completedBy ? 3 : !branch ? 0 : linked ? 2 : 1);
  const steps = [t('ui.plannerWorkProgress.start'), t('ui.plannerWorkProgress.work'), t('ui.plannerWorkProgress.reviewPr'), t('ui.plannerWorkProgress.done')];
  return (
    <ol className="planner-work-progress" aria-label={t('ui.plannerWorkProgress.workflowPhases')}>
      {steps.map((step, index) => (
        <li key={step} aria-current={index === phase ? 'step' : undefined} className={index < phase ? 'complete' : ''}>
          <span aria-hidden="true">{index < phase ? <Check size={13} /> : index + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}
