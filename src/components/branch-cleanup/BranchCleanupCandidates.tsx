import { GitBranch, Lock, Server } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { BranchCleanupCandidate, BranchCleanupTarget } from '@/shared/ipc/branchCleanup';
import { branchCleanupReasonText } from './branchCleanupText';

type Props = {
  candidates: BranchCleanupCandidate[];
  targets: BranchCleanupTarget[];
  selected: Set<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
};
export function BranchCleanupCandidates({ candidates, targets, selected, disabled, onToggle }: Props) {
  const { t, locale } = useI18n();
  return (
    <div className="branch-cleanup-candidates">
      {[...candidates]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((candidate) => {
          const target = targets.find((entry) => entry.id === candidate.targetId);
          const explanations = [
            ...new Map([...candidate.reasons, ...candidate.blocks].map((reason) => [`${reason.code}:${reason.detail ?? ''}`, reason])).values(),
          ];
          return (
            <article
              key={candidate.id}
              data-cleanup-name={candidate.name}
              data-cleanup-kind={candidate.kind}
              className={`branch-cleanup-candidate${candidate.blocks.length ? ' is-blocked' : ''}`}
            >
              <label className="branch-cleanup-choice">
                <input
                  type="checkbox"
                  checked={selected.has(candidate.id)}
                  disabled={disabled || Boolean(candidate.blocks.length)}
                  onChange={() => onToggle(candidate.id)}
                  aria-label={t('ui.branchCleanupCandidates.selectNameForDeletion', { name: candidate.name })}
                />
                <span className="branch-cleanup-name">
                  {candidate.blocks.length ? <Lock size={14} /> : candidate.kind === 'server' ? <Server size={14} /> : <GitBranch size={14} />}
                  <strong>{candidate.name}</strong>
                  <code>{candidate.oid.slice(0, 10)}</code>
                </span>
                <span className={`branch-cleanup-badge ${candidate.classification}`}>
                  {candidate.classification === 'merged'
                    ? t('ui.branchCleanupCandidates.merged')
                    : candidate.classification === 'orphaned'
                      ? t('ui.branchCleanupCandidates.possiblyOrphaned')
                      : candidate.blocks.length
                        ? t('ui.branchCleanupCandidates.keep')
                        : t('ui.branchCleanupCandidates.manualReview')}
                </span>
              </label>
              <div className="branch-cleanup-details">
                {candidate.endpoint && (
                  <div>
                    {candidate.remoteName} · {candidate.endpoint}
                  </div>
                )}
                {candidate.upstream && <div>{t('ui.branchCleanupCandidates.upstreamBranch', { branch: candidate.upstream ?? '' })}</div>}
                <div>{t('ui.common.labelValue', { label: t('ui.branchCleanupCandidates.comparison'), value: target?.name ?? t('utils.display.noValue') })}</div>
                <div>
                  {t('ui.common.labelValue', {
                    label: t('ui.branchCleanupCandidates.lastCommit'),
                    value: candidate.lastCommitAt === null ? t('utils.display.noValue') : new Date(candidate.lastCommitAt).toLocaleDateString(locale),
                  })}
                  {candidate.unmergedCommitCount !== null && candidate.unmergedCommitCount > 0 && (
                    <>
                      {' '}
                      ·{' '}
                      {t('ui.branchCleanupCandidates.unmergedCommitCountCommitsOutsideTheTargetHistory', {
                        count: candidate.unmergedCommitCount,
                        value: candidate.unmergedCommitCount.toLocaleString(locale),
                      })}
                    </>
                  )}
                </div>
                <ul>
                  {explanations.map((reason, index) => (
                    <li key={index}>{branchCleanupReasonText(reason, t)}</li>
                  ))}
                </ul>
                {candidate.worktrees.length > 0 && (
                  <div className="branch-cleanup-worktrees">
                    {candidate.worktrees.map((worktree) => (
                      <code key={worktree}>{worktree}</code>
                    ))}
                  </div>
                )}
              </div>
            </article>
          );
        })}
    </div>
  );
}
