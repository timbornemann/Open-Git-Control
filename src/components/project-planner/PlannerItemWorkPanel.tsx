import { useI18n } from '@/i18n';
import type { PlannerItem } from '@/types/projectPlanner';
import { GitBranch, ArrowUpRight } from 'lucide-react';
import { activePlannerBranch } from '@/shared/plannerWork';
import { requestPlannerWork } from './plannerWorkDialogState';

export function PlannerItemWorkPanel({
  item,
  original,
  repoPath,
  onReload,
  onNavigate,
  onMaterialize,
}: {
  item: PlannerItem;
  original: PlannerItem;
  repoPath: string | null;
  onReload(): void;
  onNavigate(): void;
  onMaterialize(): void;
}) {
  const { t } = useI18n();
  const branch = activePlannerBranch(item);
  return (
    <>
      {item.updatedAt !== original.updatedAt && (
        <p role="status">
          {t('ui.plannerItemWorkPanel.theSavedTaskWasUpdatedYourDraft')}{' '}
          <button type="button" onClick={onReload}>
            {t('ui.plannerItemWorkPanel.discardDraftAndReload')}
          </button>
        </p>
      )}
      {repoPath ? (
        <button type="button" className="planner-btn planner-btn-secondary planner-work-entry" onClick={() => requestPlannerWork(repoPath, item, onNavigate)}>
          <GitBranch size={15} />
          {branch ? t('ui.plannerItemWorkPanel.openTaskWorkflow') : t('ui.plannerItemWorkPanel.startWork')}
          <ArrowUpRight size={14} />
        </button>
      ) : (
        <button type="button" onClick={onMaterialize}>
          {t('ui.plannerItemWorkPanel.createARepositoryToStartWork')}
        </button>
      )}
    </>
  );
}
