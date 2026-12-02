import { useState } from 'react';
import { useI18n } from '@/i18n';
import type { PlannerBranchReference } from '@/types/projectPlanner';
import type { PlannerWorkDetails } from '@/types/plannerWork';
import type { PlannerWorkAction } from './usePlannerWorkDetails';

export function PlannerWorkOptions({
  branch,
  details,
  busy,
  update,
}: {
  branch: PlannerBranchReference;
  details?: PlannerWorkDetails;
  busy: boolean;
  update(action: PlannerWorkAction): Promise<void>;
}) {
  const { t } = useI18n();
  const [replacement, setReplacement] = useState('');
  const [archive, setArchive] = useState(false);
  return (
    <details className="planner-work-disclosure" open={details?.branchMissing || undefined}>
      <summary>{t('ui.plannerWorkOptions.workflowOptions')}</summary>
      <div className="planner-work-options">
        {!branch.completedBy && (
          <div>
            <p>{t('ui.plannerWorkOptions.statusAutomation')}</p>
            <small>{t('ui.plannerWorkOptions.aConfirmedPrMergeMovesTheTask')}</small>
            <button type="button" disabled={busy || !details?.revision} onClick={() => void update({ action: 'automation', paused: !branch.automationPaused })}>
              {branch.automationPaused ? t('ui.plannerWorkOptions.resumeAutomation') : t('ui.plannerWorkOptions.pauseAutomation')}
            </button>
          </div>
        )}
        {details?.branchMissing && (
          <label>
            {t('ui.plannerWorkOptions.assignAnExistingReplacementBranch')}
            <input value={replacement} onChange={(e) => setReplacement(e.target.value)} />
            <button
              type="button"
              disabled={busy || !replacement.trim() || !details?.revision}
              onClick={() => void update({ action: 'assign-branch', branchName: replacement.trim() })}
            >
              {t('ui.plannerWorkOptions.assignAndPauseAutomation')}
            </button>
          </label>
        )}
        {archive ? (
          <div className="planner-work-notice" role="group" aria-label={t('ui.plannerWorkOptions.confirmArchive')}>
            <p>{t('ui.plannerWorkOptions.archiveAssignment')}</p>
            <small>{t('ui.plannerWorkOptions.historyIsRetainedStatusAutomationEndsYou')}</small>
            <div className="planner-work-actions">
              <button type="button" disabled={busy} onClick={() => setArchive(false)}>
                {t('ui.common.cancel')}
              </button>
              <button type="button" disabled={busy || !details?.revision} onClick={() => void update({ action: 'archive' })}>
                {t('ui.plannerWorkOptions.archiveNow')}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" disabled={busy || !details?.revision} onClick={() => setArchive(true)}>
            {t('ui.plannerWorkOptions.archiveAssignment2')}
          </button>
        )}
      </div>
    </details>
  );
}
