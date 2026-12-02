import { CheckCircle2, GitBranch, Upload } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { activePlannerBranch, plannerWorkReferenceKey } from '@/shared/plannerWork';
import type { PlannerItem } from '@/types/projectPlanner';
import type { PlannerWorkDetails } from '@/types/plannerWork';
import { PlannerWorkPhaseLabel } from './PlannerWorkPhaseLabel';

type SummaryProps = {
  item: PlannerItem;
  details?: PlannerWorkDetails;
  currentBranch: string;
  busy: boolean;
  loading: boolean;
  onSetup(): void;
  onPublish(): void;
  onCreatePr(): void;
};

function WorkActions({ item, details, currentBranch, busy, loading, onSetup, onPublish, onCreatePr }: SummaryProps) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const branch = activePlannerBranch(item);
  const refs = item.references?.pullRequests.filter((entry) => entry.workflowId === branch?.id) || [];
  const openPr = refs.find((ref) =>
    details?.requests.some((entry) => plannerWorkReferenceKey(entry) === plannerWorkReferenceKey(ref) && entry.state === 'open'),
  );
  const mergedPr = refs.find((ref) =>
    details?.requests.some((entry) => plannerWorkReferenceKey(entry) === plannerWorkReferenceKey(ref) && entry.state === 'merged'),
  );
  if (!branch || branch.completedBy)
    return (
      <button type="button" className="planner-btn planner-btn-primary" disabled={busy} onClick={onSetup}>
        {branch ? t('ui.plannerWorkSummary.startNewWork') : t('ui.plannerWorkSummary.startWork')}
      </button>
    );
  if (!openPr && mergedPr && details?.completion !== 'new-work')
    return (
      <button type="button" className="planner-btn planner-btn-secondary" onClick={() => void openExternalUrl(mergedPr.url)}>
        {t('ui.plannerWorkSummary.openMergedPr')}
      </button>
    );
  if (details?.branchMissing) return null;
  return (
    <>
      {currentBranch !== branch.name && (
        <button type="button" className="planner-btn planner-btn-primary" disabled={busy || loading} onClick={onSetup}>
          {t('ui.plannerWorkSummary.switchToTaskBranch')}
        </button>
      )}
      <button
        type="button"
        className={`planner-btn ${currentBranch === branch.name && !openPr ? 'planner-btn-primary' : 'planner-btn-secondary'}`}
        disabled={busy || loading}
        onClick={onPublish}
      >
        <Upload size={14} />
        {t('ui.plannerWorkSummary.publishBranch')}
      </button>
      {mergedPr && !openPr && (
        <button type="button" className="planner-btn planner-btn-secondary" onClick={() => void openExternalUrl(mergedPr.url)}>
          {t('ui.plannerWorkSummary.openMergedPr')}
        </button>
      )}
      {openPr ? (
        <button type="button" className="planner-btn planner-btn-primary" onClick={() => void openExternalUrl(openPr.url)}>
          {t('ui.plannerWorkSummary.openPr')}
        </button>
      ) : (
        <button type="button" className="planner-btn planner-btn-secondary" disabled={busy || !details?.hostingRepository} onClick={onCreatePr}>
          {t('ui.plannerWorkSummary.createPr')}
        </button>
      )}
    </>
  );
}

export function PlannerWorkSummary(props: SummaryProps) {
  const { item, details, currentBranch } = props;
  const { t } = useI18n();
  const branch = activePlannerBranch(item);
  const linked = item.references?.pullRequests.some((entry) => entry.workflowId === branch?.id);
  const active = Boolean(branch && !details?.branchMissing && currentBranch === branch.name);
  return (
    <div className="planner-work-summary">
      <h4>
        <PlannerWorkPhaseLabel item={item} details={details} />
      </h4>
      {branch ? (
        <>
          <div className="planner-work-branch">
            <GitBranch size={15} />
            <code>{branch.name}</code>
            {active && (
              <span className="planner-work-active">
                <CheckCircle2 size={13} />
                {t('ui.plannerWorkSummary.activeHere')}
              </span>
            )}
          </div>
          <p className="planner-work-muted">
            {t('ui.plannerWorkSummary.targetBranch')} <code>{branch.baseRef.replace(/^refs\/(heads|remotes)\//, '')}</code>
          </p>
          {!active && !details?.branchMissing && (
            <p>
              {t('ui.plannerWorkSummary.currentlyCheckedOut')} <code>{currentBranch || t('ui.plannerWorkSummary.noBranch')}</code>
            </p>
          )}
        </>
      ) : (
        <p>{t('ui.plannerWorkSummary.createADedicatedBranchForThisTask')}</p>
      )}
      {branch && !branch.completedBy && (
        <p className="planner-work-next">
          {linked ? t('ui.plannerWorkSummary.nextCheckThePrStateAutomaticCompletion') : t('ui.plannerWorkSummary.commitChangesOnTheTaskBranchPublish')}
        </p>
      )}
      <div className="planner-work-actions">
        <WorkActions {...props} />
      </div>
    </div>
  );
}
