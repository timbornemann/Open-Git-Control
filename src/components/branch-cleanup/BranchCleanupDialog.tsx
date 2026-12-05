import { useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { BranchCleanupResult } from '@/shared/ipc/branchCleanup';
import { BranchCleanupConfirmation } from './BranchCleanupConfirmation';
import { BranchCleanupGroups } from './BranchCleanupGroups';
import { useBranchCleanup } from './useBranchCleanup';
import { branchCleanupMessage, branchCleanupPhase } from './branchCleanupText';
import './branchCleanup.css';

type Props = { repoPath: string; onClose: () => void; onChanged: () => void; onOpenWorktree: (path: string) => void };
export function BranchCleanupDialog({ repoPath, onClose, onChanged, onOpenWorktree }: Props) {
  const { t, locale } = useI18n();
  const model = useBranchCleanup(repoPath, onChanged);
  const { inspection, selected, result, busy, scope } = model;
  const [review, setReview] = useState<{ planId: string; selected: Set<string>; count: string } | null>(null);
  const reviewing = review && inspection?.id === review.planId && review.selected === selected ? review : null;
  const chosen = inspection?.candidates.filter((candidate) => selected.has(candidate.id)) ?? [];
  const expectedCount = chosen.length.toLocaleString(locale, { useGrouping: false });
  const countMatches = reviewing?.count.trim() === expectedCount;
  const localCount = chosen.filter((candidate) => candidate.kind === 'local').length;
  const serverCount = chosen.length - localCount;
  const selectionLabels = {
    local: t('ui.branchCleanupDialog.localBranches', { count: localCount, value: localCount.toLocaleString(locale) }),
    server: t('ui.branchCleanupDialog.serverBranches', { count: serverCount, value: serverCount.toLocaleString(locale) }),
  };
  const protectionDirty = Boolean(inspection && model.patterns !== inspection.protectedPatterns.join('\n'));
  const close = () => {
    model.cancel();
    if (busy !== 'execute') onClose();
  };
  const submit = () => {
    if (result) {
      onClose();
      return;
    }
    if (!inspection || !chosen.length || busy || protectionDirty) return;
    if (!scope) {
      void model.execute();
      return;
    }
    if (!reviewing) {
      setReview({ planId: inspection.id, selected, count: '' });
      return;
    }
    if (countMatches) void model.execute({ kind: scope, candidateIds: [...reviewing.selected] });
  };
  const disabled = Boolean(busy) || (!result && (!chosen.length || protectionDirty || Boolean(reviewing && !countMatches)));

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
          : reviewing
            ? t('ui.common.delete')
            : scope
              ? t('ui.branchCleanupDialog.reviewSelection')
              : t('ui.branchCleanupDialog.deleteSelection', selectionLabels)
      }
      cancelLabel={
        model.cancelling ? t('ui.branchCleanupDialog.cancelling') : busy === 'execute' ? t('ui.branchCleanupDialog.stopFurtherDeletions') : undefined
      }
      secondaryActionLabel={reviewing && !result ? t('ui.branchCleanupDialog.backToSelection') : t('ui.branchCleanupDialog.inspectAgain')}
      onSecondaryAction={busy ? undefined : reviewing && !result ? () => setReview(null) : () => void model.refresh()}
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
          <BranchCleanupResults result={result} />
        ) : reviewing ? (
          <BranchCleanupConfirmation
            candidates={chosen}
            count={reviewing.count}
            expectedCount={expectedCount}
            disabled={Boolean(busy)}
            onCountChange={(count) => setReview({ ...reviewing, count })}
          />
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
                scope={scope}
                onSelectScope={model.selectScope}
                onOpenWorktree={onOpenWorktree}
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

function BranchCleanupResults({ result }: { result: BranchCleanupResult }) {
  const { t, locale } = useI18n();
  const count = result.outcomes.filter((outcome) => outcome.status === 'deleted').length;
  const statusText = {
    deleted: t('ui.branchCleanupDialog.deleted'),
    skipped: t('ui.branchCleanupDialog.skipped'),
    unknown: t('ui.branchCleanupDialog.outcomeUnknownInspectAgain'),
    failed: t('ui.common.failed'),
  };
  return (
    <>
      <p role="status" className="branch-cleanup-summary">
        <CheckCircle2 size={18} />
        {t('ui.branchCleanupDialog.statusBranchesDeleted', { count, value: count.toLocaleString(locale) })}
        {result.cancelled && ` ${branchCleanupMessage('cancelled', t)}`}
      </p>
      <ul className="branch-cleanup-results">
        {result.outcomes.map((outcome) => (
          <li key={outcome.id}>
            <strong>{outcome.name}</strong> · {outcome.kind === 'local' ? t('ui.branchCleanupDialog.local') : outcome.endpoint}
            <span className={`branch-cleanup-outcome ${outcome.status}`}>{statusText[outcome.status]}</span>
            <small>{branchCleanupMessage(outcome.message, t)}</small>
          </li>
        ))}
      </ul>
    </>
  );
}
