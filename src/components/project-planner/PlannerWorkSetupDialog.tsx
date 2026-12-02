import { localizeError } from '@/shared/utilityMessages';
import { useEffect, useState } from 'react';
import { DialogFrame } from '@/components/DialogFrame';
import { useProjectPlanner } from '@/contexts/ProjectPlannerContext';
import { useI18n } from '@/i18n';
import { plannerClient } from '@/services/plannerClient';
import type { PlannerWorkInspection, PlannerStartWorkResult } from '@/types/plannerWork';
import type { PlannerItem } from '@/types/projectPlanner';
import type { PlannerWorkDialogTarget } from './plannerWorkDialogState';
import { PlannerWorkProgress } from './PlannerWorkProgress';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { prepareBranchChange, useBranchChangeDialogState } from '@/components/branch-change/branchChangeDialogState';
import { getElectronApi } from '@/services/electronApi';
import { PlannerWorkRecoveryReview } from './PlannerWorkRecoveryReview';
import '@/styles/project-planner.css';

const hasBranchChangeApi = () => Boolean(getElectronApi()?.git?.inspectBranchChange);
function setupDisabled(busy: boolean, partial: PlannerStartWorkResult | undefined, reviewed: boolean, cannotStart: boolean) {
  if (busy) return true;
  return partial ? Boolean(partial.requiresChangesReview && !reviewed) : cannotStart;
}

function startDisabled(inspection: PlannerWorkInspection | undefined, name: string, base: string, occupied: boolean, acceptChanges: boolean) {
  return (
    !inspection || !name.trim() || (!inspection.existing && !base) || occupied || (inspection.changes.length > 0 && !acceptChanges && !hasBranchChangeApi())
  );
}

export function PlannerWorkSetupDialog({
  target,
  currentBranch,
  onChanged,
  onComplete,
  onClose,
}: {
  target: PlannerWorkDialogTarget;
  currentBranch: string;
  onChanged(): void;
  onComplete(item?: PlannerItem, branchName?: string): void;
  onClose(): void;
}) {
  const { activateRepositoryProject, refresh } = useProjectPlanner();
  const { t } = useI18n();
  const [inspection, setInspection] = useState<PlannerWorkInspection>();
  const [name, setName] = useState('');
  const [base, setBase] = useState('');
  const [acceptChanges, setAcceptChanges] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setError] = useState<Error | string>('');
  const error = localizeError(failure, t);
  const [partial, setPartial] = useState<PlannerStartWorkResult>();
  const [recoveredChanges, setRecoveredChanges] = useState(false);
  const [revision, setRevision] = useState(0);
  const suspended = useBranchChangeDialogState((value) => Boolean(value.pending));

  useEffect(() => {
    let current = true;
    setInspection(undefined);
    setError('');
    setPartial(undefined);
    setRecoveredChanges(false);
    setAcceptChanges(false);
    setBusy(true);
    void plannerClient
      .inspectWork({ repoPath: target.repoPath, itemId: target.item.id })
      .then((result) => {
        if (!current) return;
        if (!result.success) {
          setError(result.error);
          return;
        }
        setInspection(result.data);
        if (result.data.recoveryId)
          setPartial({ branch: result.data.suggestedName, recoveryId: result.data.recoveryId, requiresChangesReview: result.data.requiresChangesReview });
        setName(result.data.suggestedName);
        setBase(result.data.defaultBase);
      })
      .catch((e: unknown) => {
        if (current) setError(e instanceof Error ? e : String(e));
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [target, revision]);

  const occupied = inspection?.worktrees.find((tree) => tree.branch === name && normalizeRepoPathKey(tree.path) !== normalizeRepoPathKey(target.repoPath));
  const existing = inspection?.existing;
  const alreadyActive = Boolean(existing && currentBranch === name && !partial);
  const complete = async (item?: PlannerItem) => {
    await refresh();
    onChanged();
    onComplete(item, name);
  };
  const start = async () => {
    if (!inspection || busy || alreadyActive) return;
    setBusy(true);
    setError('');
    try {
      const branchChange =
        inspection.changes.length && hasBranchChangeApi()
          ? await prepareBranchChange(
              target.repoPath,
              inspection.existing ? { kind: 'existing', branch: name } : { kind: 'create', branch: name, startPoint: base },
            )
          : undefined;
      if (branchChange === null) return;
      const result = await plannerClient.startWork({
        repoPath: target.repoPath,
        itemId: target.item.id,
        planId: inspection.planId,
        branchName: name,
        baseRef: base,
        acceptChanges: Boolean(branchChange) || acceptChanges,
        ...(branchChange ? { branchChange } : {}),
      });
      if (!result.success) {
        setError(result.error);
        setInspection(undefined);
        return;
      }
      if (result.data.recoveryId) {
        setPartial(result.data);
        setError(result.data.error || '');
        onChanged();
        return;
      }
      await complete(result.data.item);
    } catch (e) {
      setError(e instanceof Error ? e : String(e));
    } finally {
      setBusy(false);
    }
  };
  const recover = async () => {
    if (!partial?.recoveryId) return;
    setBusy(true);
    try {
      const details = await plannerClient.getWork({ repoPath: target.repoPath, itemId: target.item.id });
      const result = await plannerClient.updateWork({
        repoPath: target.repoPath,
        itemId: target.item.id,
        expectedRevision: details.success ? details.data.revision || '' : '',
        action: 'recover',
        recoveryId: partial.recoveryId,
        acceptRecoveredChanges: recoveredChanges,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      await complete(result.data);
    } catch (e) {
      setError(e instanceof Error ? e : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogFrame
      open={!suspended}
      title={existing ? t('ui.plannerWorkSetupDialog.switchToTaskBranch') : t('ui.plannerWorkSetupDialog.startWork')}
      onClose={() => {
        if (!busy) onClose();
      }}
      cancelLabel={existing ? t('ui.plannerWorkSetupDialog.backToOverview') : t('ui.common.cancel')}
      onConfirm={alreadyActive ? undefined : partial ? () => void recover() : () => void start()}
      confirmLabel={
        partial
          ? t('ui.plannerWorkSetupDialog.recoverAssignment')
          : existing
            ? t('ui.plannerWorkSetupDialog.switchBranch')
            : t('ui.plannerWorkSetupDialog.createBranchAndStart')
      }
      confirmDisabled={setupDisabled(busy, partial, recoveredChanges, startDisabled(inspection, name, base, Boolean(occupied), acceptChanges))}
    >
      <div className="planner-dialog-form planner-work">
        <h3>{target.item.title}</h3>
        <PlannerWorkProgress item={inspection?.item || target.item} phase={existing ? undefined : 0} />
        {busy && <p role="status">{t('ui.plannerWorkSetupDialog.checkingWorkingState')}</p>}
        {error && (
          <p role="alert" className="hosting-error">
            {error}
          </p>
        )}
        {alreadyActive ? (
          <p role="status" className="planner-work-notice">
            {t('ui.plannerWorkSetupDialog.thisTaskBranchIsAlreadyActiveHere')}
          </p>
        ) : partial ? (
          <PlannerWorkRecoveryReview
            partial={partial}
            repo={target.repoPath}
            accepted={recoveredChanges}
            busy={busy}
            onAccept={setRecoveredChanges}
            onClose={onClose}
          />
        ) : (
          <>
            <label>
              {t('ui.plannerWorkSetupDialog.workBranch')}
              <input value={name} onChange={(e) => setName(e.target.value)} disabled={busy || Boolean(existing)} maxLength={80} />
            </label>
            {!existing && (
              <label>
                {t('ui.plannerWorkSetupDialog.baseBranch')}
                <select value={base} onChange={(e) => setBase(e.target.value)} disabled={busy}>
                  <option value="">{t('ui.plannerWorkSetupDialog.chooseABaseExplicitly')}</option>
                  {inspection?.bases.map((entry) => (
                    <option key={entry.ref} value={entry.ref}>
                      {entry.ref.replace(/^refs\/(heads|remotes)\//, '')} · {entry.sha.slice(0, 10)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!inspection?.defaultBase && !existing && <p>{t('ui.plannerWorkSetupDialog.theDefaultBranchIsUnknownOrLocal')}</p>}
            {occupied && (
              <div role="status">
                <p>
                  {t('ui.plannerWorkSetupDialog.thisBranchIsCheckedOutInA')} <code>{occupied.path}</code>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    target.onNavigate?.();
                    onClose();
                    void activateRepositoryProject(occupied.path);
                  }}
                >
                  {t('ui.plannerWorkSetupDialog.switchToWorktree')}
                </button>
              </div>
            )}
            {Boolean(inspection?.changes.length) && (
              <>
                <p>{t('ui.plannerWorkSetupDialog.uncommittedChanges')}</p>
                <ul className="planner-work-list">
                  {inspection?.changes.map((file) => (
                    <li key={file}>
                      <code>{file}</code>
                    </li>
                  ))}
                </ul>
                {!hasBranchChangeApi() && (
                  <label className="planner-work-checkbox">
                    <input type="checkbox" checked={acceptChanges} onChange={(e) => setAcceptChanges(e.target.checked)} disabled={busy} />
                    {t('ui.plannerWorkSetupDialog.explicitlyCarryTheseChanges')}
                  </label>
                )}
                {hasBranchChangeApi() && <p>{t('ui.plannerWorkSetupDialog.beforeSwitchingReviewTheseChangesInThe')}</p>}
              </>
            )}
            <p>{t('ui.plannerWorkSetupDialog.afterASuccessfulCheckoutTheTaskMoves')}</p>
            <button type="button" disabled={busy} onClick={() => setRevision((value) => value + 1)}>
              {t('ui.plannerWorkSetupDialog.reviewAgain')}
            </button>
          </>
        )}
      </div>
    </DialogFrame>
  );
}
