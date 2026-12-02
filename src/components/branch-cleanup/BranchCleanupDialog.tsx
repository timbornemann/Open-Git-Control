import { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { BranchCleanupGroups } from './BranchCleanupGroups';
import { useBranchCleanup } from './useBranchCleanup';
import { branchCleanupMessage, branchCleanupPhase } from './branchCleanupText';
import './branchCleanup.css';

type Props = { repoPath: string; onClose: () => void; onChanged: () => void };
export function BranchCleanupDialog({ repoPath, onClose, onChanged }: Props) {
  const { t, locale } = useI18n();
  const model = useBranchCleanup(repoPath, onChanged);
  const { inspection, selected, result, busy } = model;
  const [forceReview, setForceReview] = useState(false);
  const [forceConfirmed, setForceConfirmed] = useState(false);
  useEffect(() => {
    setForceReview(false);
    setForceConfirmed(false);
  }, [inspection?.id, selected]);
  const chosen = inspection?.candidates.filter((candidate) => selected.has(candidate.id)) ?? [];
  const forced = chosen.filter((candidate) => candidate.requiresForce);
  const deletedCount = result?.outcomes.filter((outcome) => outcome.status === 'deleted').length ?? 0;
  const localCount = chosen.filter((candidate) => candidate.kind === 'local').length;
  const serverCount = chosen.length - localCount;
  const selectionLabels = {
    local: t('ui.branchCleanupDialog.localBranches', { count: localCount, value: localCount.toLocaleString(locale) }),
    server: t('ui.branchCleanupDialog.serverBranches', { count: serverCount, value: serverCount.toLocaleString(locale) }),
  };
  const protectionDirty = Boolean(inspection && model.patterns !== inspection.protectedPatterns.join('\n'));
  const close = () => {
    if (busy === 'execute') model.cancel();
    else {
      model.cancel();
      onClose();
    }
  };
  const submit = () => {
    if (protectionDirty && !result) return;
    if (result) {
      onClose();
      return;
    }
    if (forced.length && !forceReview) {
      setForceReview(true);
      return;
    }
    if (forced.length && !forceConfirmed) return;
    void model.execute(forced.map((candidate) => candidate.id));
  };
  const disabled = Boolean(busy) || (!result && (!chosen.length || protectionDirty || (forceReview && !forceConfirmed)));

  return (
    <DialogFrame
      open
      title={t('ui.branchCleanupDialog.cleanUpBranches')}
      onClose={close}
      onConfirm={submit}
      confirmDisabled={disabled}
      confirmVariant={result ? 'default' : 'danger'}
      closeOnBackdrop={!busy}
      confirmLabel={
        result
          ? t('ui.branchCleanupDialog.done')
          : forced.length && !forceReview
            ? t('ui.branchCleanupDialog.reviewSelection')
            : t('ui.branchCleanupDialog.deleteSelection', selectionLabels)
      }
      cancelLabel={
        model.cancelling ? t('ui.branchCleanupDialog.cancelling') : busy === 'execute' ? t('ui.branchCleanupDialog.stopFurtherDeletions') : undefined
      }
      secondaryActionLabel={forceReview && !result ? t('ui.branchCleanupDialog.backToSelection') : t('ui.branchCleanupDialog.inspectAgain')}
      onSecondaryAction={
        busy
          ? undefined
          : forceReview && !result
            ? () => {
                setForceReview(false);
                setForceConfirmed(false);
              }
            : () => void model.refresh()
      }
    >
      <div className="branch-cleanup-dialog">
        <p className="branch-cleanup-repository" title={repoPath}>
          {repoPath}
        </p>
        {busy && (
          <p className="branch-cleanup-progress" role="status" aria-live="polite">
            <Loader2 size={16} className="branch-cleanup-spin" />
            {model.cancelling ? t('ui.branchCleanupDialog.finishingTheActiveOperationAndVerifyingIts') : branchCleanupPhase(model.phase, t)}
          </p>
        )}
        {model.error && (
          <p role="alert" className="branch-cleanup-error">
            {branchCleanupMessage(model.error, t)}
          </p>
        )}
        {protectionDirty && !result && <p role="status">{t('ui.branchCleanupDialog.saveProtectionChangesAndInspectAgainBefore')}</p>}
        {result ? (
          <>
            <p role="status" className="branch-cleanup-summary">
              <CheckCircle2 size={18} />
              {t('ui.branchCleanupDialog.statusBranchesDeleted', { count: deletedCount, value: deletedCount.toLocaleString(locale) })}
              {result.cancelled && ` ${branchCleanupMessage('cancelled', t)}`}
            </p>
            <ul className="branch-cleanup-results">
              {result.outcomes.map((outcome) => (
                <li key={outcome.id}>
                  <strong>{outcome.name}</strong> · {outcome.kind === 'local' ? t('ui.branchCleanupDialog.local') : outcome.endpoint}
                  <span className={`branch-cleanup-outcome ${outcome.status}`}>
                    {outcome.status === 'deleted'
                      ? t('ui.branchCleanupDialog.deleted')
                      : outcome.status === 'skipped'
                        ? t('ui.branchCleanupDialog.skipped')
                        : outcome.status === 'unknown'
                          ? t('ui.branchCleanupDialog.outcomeUnknownInspectAgain')
                          : t('ui.common.failed')}
                  </span>
                  <small>{branchCleanupMessage(outcome.message, t)}</small>
                </li>
              ))}
            </ul>
          </>
        ) : forceReview ? (
          <>
            <div className="branch-cleanup-force-warning">
              <AlertTriangle size={20} />
              <p>{t('ui.branchCleanupDialog.theseBranchesContainCommitsOutsideTheComparison')}</p>
            </div>
            <ul>
              {forced.map((candidate) => (
                <li key={candidate.id}>
                  <strong>{candidate.name}</strong> · {candidate.kind === 'local' ? t('ui.branchCleanupDialog.local') : candidate.endpoint}
                  {' · '}
                  {candidate.unmergedCommitCount === null
                    ? t('ui.branchCleanupDialog.unknownUnmergedCommits')
                    : t('ui.branchCleanupDialog.unmergedCommitCountUnmergedCommits', {
                        count: candidate.unmergedCommitCount,
                        value: candidate.unmergedCommitCount.toLocaleString(locale),
                      })}
                </li>
              ))}
            </ul>
            <label className="branch-cleanup-force-confirm">
              <input type="checkbox" checked={forceConfirmed} disabled={Boolean(busy)} onChange={(event) => setForceConfirmed(event.target.checked)} />
              {t('ui.branchCleanupDialog.iExplicitlyConfirmDeletingTheseBranchesWith')}
            </label>
          </>
        ) : (
          inspection && (
            <>
              <div className="branch-cleanup-targets">
                {inspection.comparisons.map((comparison) => (
                  <label key={comparison.id}>
                    <span>{comparison.id === 'local' ? t('ui.branchCleanupDialog.comparisonForLocalBranches') : comparison.label}</span>
                    <select
                      data-cleanup-comparison={comparison.id}
                      value={comparison.targetId ?? ''}
                      disabled={Boolean(busy)}
                      onChange={(event) => void model.setTarget(comparison.id, event.target.value)}
                    >
                      <option value="" disabled>
                        {t('ui.branchCleanupDialog.chooseComparisonTarget')}
                      </option>
                      {inspection.targets
                        .filter((target) => target.comparisonId === comparison.id)
                        .map((target) => (
                          <option key={target.id} value={target.id}>
                            {target.name}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
              {inspection.warnings.length > 0 && (
                <details className="branch-cleanup-warnings">
                  <summary>
                    <AlertTriangle size={14} />
                    {t('ui.branchCleanupDialog.inspectionPartiallyLimited')}
                  </summary>
                  <p>{t('ui.branchCleanupDialog.localResultsMayUseAnOlderState')}</p>
                  <ul>
                    {inspection.warnings.map((warning, index) => (
                      <li key={index}>{warning}</li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="branch-cleanup-summary">{t('ui.branchCleanupDialog.selectionSummary', selectionLabels)}</p>
              <BranchCleanupGroups
                inspection={inspection}
                selected={selected}
                disabled={Boolean(busy)}
                onToggle={model.toggle}
                onSelectMerged={model.selectMerged}
              />
              <details className="branch-cleanup-protection">
                <summary>
                  <Shield size={15} />
                  {t('ui.branchCleanupDialog.additionalBranchProtection')}
                </summary>
                <label>
                  {t('ui.branchCleanupDialog.protectedNamesAndPatternsOneEntryPer')}
                  <textarea rows={5} value={model.patterns} disabled={Boolean(busy)} onChange={(event) => model.setPatterns(event.target.value)} />
                </label>
                <p>{t('ui.branchCleanupDialog.matchesAnyCharactersMainMasterDevelopAnd')}</p>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(busy) || model.patterns === inspection.protectedPatterns.join('\n')}
                  icon={<RefreshCw size={13} />}
                  data-tutorial="cleanup-save-protection"
                  onClick={() => void model.savePatterns()}
                >
                  {t('ui.branchCleanupDialog.saveProtectionAndInspectAgain')}
                </Button>
              </details>
            </>
          )
        )}
      </div>
    </DialogFrame>
  );
}
