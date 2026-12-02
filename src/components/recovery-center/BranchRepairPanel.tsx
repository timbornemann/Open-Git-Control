import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import { branchRecoveryClient } from '@/services/branchRecoveryClient';
import type { BranchHeadProblem, BranchRecoveryInspection, BranchRecoverySource } from '@/shared/ipc/branchRecovery';
import { BranchHeadNotice } from './BranchHeadNotice';

const sourceLabel = (source: BranchRecoverySource, t: CatalogTranslateFn) => {
  switch (source) {
    case 'branch-reflog':
      return t('ui.branchRepairPanel.branchReflog');
    case 'head-reflog':
      return t('ui.branchRepairPanel.headReflog');
    case 'last-seen':
      return t('ui.branchRepairPanel.lastVerifiedBranchTip');
    case 'bundle':
      return t('ui.branchRepairPanel.gitBundle');
  }
};

export function BranchRepairPanel({
  repoPath,
  refreshTrigger,
  observedProblem,
  onRepaired,
}: {
  repoPath: string;
  refreshTrigger?: number;
  observedProblem?: BranchHeadProblem | null;
  onRepaired?: () => void;
}) {
  const { t, locale } = useI18n();
  const [inspection, setInspection] = useState<BranchRecoveryInspection | null>(null);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restored, setRestored] = useState('');
  const generation = useRef(0);
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);

  const inspect = useCallback(async () => {
    const request = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const result = await branchRecoveryClient.inspect(repoPath);
      if (generation.current !== request) return;
      if (!result.success) throw new Error(result.error);
      setInspection(result.data);
      setSelected(result.data?.candidates.length === 1 ? result.data.candidates[0].oid : '');
    } catch (failure) {
      if (generation.current === request) {
        setInspection(null);
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    } finally {
      if (generation.current === request) setBusy(false);
    }
  }, [repoPath]);

  useEffect(() => {
    void inspect();
    return invalidate;
  }, [inspect, invalidate, refreshTrigger]);

  const repair = async () => {
    if (!inspection?.confirmationId || !selected || busy) return;
    const request = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const result = await branchRecoveryClient.repair({ repoPath, confirmationId: inspection.confirmationId, oid: selected });
      if (generation.current !== request) return;
      if (!result.success) throw new Error(result.error);
      if (!result.data) {
        void inspect();
        return;
      }
      setRestored(result.data.oid);
      setInspection(null);
      onRepaired?.();
    } catch (failure) {
      if (generation.current !== request) return;
      setInspection({ ...inspection, confirmationId: null });
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      if (generation.current === request) setBusy(false);
    }
  };

  const problem = inspection?.problem ?? (restored ? null : observedProblem);
  if (!problem && !error && !restored) return null;
  return (
    <section className="branch-repair-panel" aria-label={t('ui.branchRepairPanel.branchRecovery')} aria-busy={busy}>
      {restored && (
        <p role="status">
          {t('ui.branchRepairPanel.branchReferenceRestored')} <code>{restored.slice(0, 12)}</code>
        </p>
      )}
      {problem && <BranchHeadNotice problem={problem} />}
      {busy && !inspection && <p role="status">{t('ui.branchRepairPanel.checkingRecoveryCandidates')}</p>}
      {inspection?.candidates.length ? (
        <fieldset disabled={busy}>
          <legend>{t('ui.branchRepairPanel.chooseACommitToRestore')}</legend>
          {inspection.candidates.map((candidate) => (
            <label className="branch-repair-candidate" key={candidate.oid}>
              <input type="radio" name="branch-recovery-candidate" checked={selected === candidate.oid} onChange={() => setSelected(candidate.oid)} />
              <span>
                <strong>{candidate.subject}</strong>
                <code>{candidate.oid}</code>
                {candidate.committedAt && <small>{new Date(candidate.committedAt).toLocaleString(locale)}</small>}
                <small>{candidate.sources.map((source) => sourceLabel(source, t)).join(' · ')}</small>
                {candidate.indexMatch && (
                  <small>
                    {candidate.indexMatch.matches
                      ? t('ui.branchRepairPanel.entriesIndexEntriesMatchThisCommit', { entries: candidate.indexMatch.entries })
                      : t('ui.branchRepairPanel.theIndexDiffersFromThisCommit')}
                  </small>
                )}
              </span>
            </label>
          ))}
        </fieldset>
      ) : (
        inspection && <p>{t('ui.branchRepairPanel.noVerifiedRecoveryCandidateIsAvailableFor')}</p>
      )}
      {error && (
        <p role="alert" className="storage-error">
          {error}
        </p>
      )}
      {inspection?.confirmationId ? (
        <Button disabled={busy || !selected} onClick={() => void repair()}>
          {busy ? t('ui.branchRepairPanel.validatingRecovery') : t('ui.branchRepairPanel.restoreBranchReference')}
        </Button>
      ) : (
        (error || inspection) && (
          <Button disabled={busy} onClick={() => void inspect()}>
            {t('ui.branchRepairPanel.checkAgain')}
          </Button>
        )
      )}
    </section>
  );
}
