import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { BranchCleanupCandidate } from '@/shared/ipc/branchCleanup';
import { branchCleanupReasonText } from './branchCleanupText';

type Props = {
  candidates: BranchCleanupCandidate[];
  count: string;
  expectedCount: string;
  disabled: boolean;
  onCountChange: (value: string) => void;
};

export function BranchCleanupConfirmation({ candidates, count, expectedCount, disabled, onCountChange }: Props) {
  const { t, locale } = useI18n();
  return (
    <>
      <div className="branch-cleanup-force-warning">
        <AlertTriangle size={20} />
        <div>
          {candidates.some((candidate) => candidate.classification !== 'merged') && (
            <p>{t('ui.branchCleanupDialog.theseBranchesContainCommitsOutsideTheComparison')}</p>
          )}
          <p>{t('ui.branchCleanupDialog.noRecoveryPoint')}</p>
        </div>
      </div>
      <ul>
        {candidates.map((candidate) => (
          <li key={candidate.id}>
            <strong>{candidate.kind === 'server' ? `${candidate.remoteName}/${candidate.name}` : candidate.name}</strong> ·{' '}
            {candidate.kind === 'local' ? t('ui.branchCleanupDialog.local') : candidate.endpoint}
            {candidate.blocks.some((reason) => reason.code === 'primary-name') && <> · {branchCleanupReasonText({ code: 'primary-name' }, t)}</>}
            {candidate.classification !== 'merged' && candidate.unmergedCommitCount !== null && (
              <>
                {' '}
                ·{' '}
                {t('ui.branchCleanupDialog.unmergedCommitCountUnmergedCommits', {
                  count: candidate.unmergedCommitCount,
                  value: candidate.unmergedCommitCount.toLocaleString(locale),
                })}
              </>
            )}
          </li>
        ))}
      </ul>
      <label className="branch-cleanup-force-confirm">
        {t('ui.branchCleanupDialog.confirmCount', { value: expectedCount })}
        <input type="text" inputMode="numeric" autoComplete="off" disabled={disabled} value={count} onChange={(event) => onCountChange(event.target.value)} />
      </label>
    </>
  );
}
