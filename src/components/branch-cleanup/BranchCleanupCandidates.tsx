import { GitBranch, Lock, Server } from 'lucide-react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { BranchCleanupCandidate, BranchCleanupTarget } from '@/shared/ipc/branchCleanup';
import { branchCleanupReasonText } from './branchCleanupText';
import { canSelectForExtendedCleanup } from '@/shared/git/branchCleanupSelection';
import { normalizeRepoPathKey } from '@/utils/repoPath';

type Props = {
  candidates: BranchCleanupCandidate[];
  targets: ReadonlyMap<string, BranchCleanupTarget>;
  selected: Set<string>;
  disabled: boolean;
  extended?: boolean;
  onSelect: (candidates: BranchCleanupCandidate[], checked: boolean) => void;
  repoPath: string;
  onOpenWorktree: (path: string) => void;
};
export function BranchCleanupCandidates({ candidates, targets, selected, disabled, extended = false, onSelect, repoPath, onOpenWorktree }: Props) {
  const { t, locale } = useI18n();
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale), [locale]);
  return (
    <div className="branch-cleanup-candidates">
      {[...candidates]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((candidate) => {
          const target = candidate.targetId ? targets.get(candidate.targetId) : undefined;
          const lastCommit = candidate.lastCommitAt === null ? null : new Date(candidate.lastCommitAt);
          const blocked = extended ? !canSelectForExtendedCleanup(candidate) : candidate.blocks.length > 0;
          const explanations = [
            ...new Map([...candidate.reasons, ...candidate.blocks].map((reason) => [`${reason.code}:${reason.detail ?? ''}`, reason])).values(),
          ];
          return (
            <article
              key={candidate.id}
              data-cleanup-name={candidate.name}
              data-cleanup-kind={candidate.kind}
              className={`branch-cleanup-candidate${blocked ? ' is-blocked' : ''}`}
            >
              <label className="branch-cleanup-choice">
                <input
                  type="checkbox"
                  checked={selected.has(candidate.id)}
                  disabled={disabled || blocked}
                  onChange={(event) => onSelect([candidate], event.currentTarget.checked)}
                  aria-label={t('ui.branchCleanupCandidates.selectNameForDeletion', { name: candidate.name })}
                  aria-describedby={candidate.endpoint ? `branch-cleanup-endpoint-${candidate.id}` : undefined}
                />
                <span className="branch-cleanup-name">
                  {blocked ? <Lock size={14} /> : candidate.kind === 'server' ? <Server size={14} /> : <GitBranch size={14} />}
                  <strong>{extended && candidate.remoteName ? `${candidate.remoteName}/${candidate.name}` : candidate.name}</strong>
                  <code>{candidate.oid.slice(0, 10)}</code>
                </span>
                <span className={`branch-cleanup-badge ${candidate.classification}`}>
                  {candidate.classification === 'merged'
                    ? t('ui.branchCleanupCandidates.merged')
                    : candidate.classification === 'orphaned'
                      ? t('ui.branchCleanupCandidates.possiblyOrphaned')
                      : blocked
                        ? t('ui.branchCleanupCandidates.keep')
                        : t('ui.branchCleanupCandidates.manualReview')}
                </span>
              </label>
              <div className="branch-cleanup-details">
                {candidate.endpoint && (
                  <div id={`branch-cleanup-endpoint-${candidate.id}`}>
                    {candidate.remoteName} · {candidate.endpoint}
                  </div>
                )}
                {candidate.upstream && <div>{t('ui.branchCleanupCandidates.upstreamBranch', { branch: candidate.upstream ?? '' })}</div>}
                <div>{t('ui.common.labelValue', { label: t('ui.branchCleanupCandidates.comparison'), value: target?.name ?? t('utils.display.noValue') })}</div>
                <div>
                  {t('ui.common.labelValue', {
                    label: t('ui.branchCleanupCandidates.lastCommit'),
                    value: lastCommit && Number.isFinite(lastCommit.getTime()) ? dateFormat.format(lastCommit) : t('utils.display.noValue'),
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
                    <li key={index}>{branchCleanupReasonText(reason.code === 'worktree' && candidate.worktrees.length ? { code: 'worktree' } : reason, t)}</li>
                  ))}
                </ul>
                {candidate.worktrees.length > 0 && (
                  <div className="branch-cleanup-worktrees">
                    {candidate.worktrees.map((worktree) => (
                      <div key={worktree}>
                        <code>{worktree}</code>{' '}
                        {candidate.kind === 'local' && normalizeRepoPathKey(worktree) !== normalizeRepoPathKey(repoPath) && (
                          <Button variant="secondary" size="xs" disabled={disabled} onClick={() => onOpenWorktree(worktree)}>
                            {t('ui.branchChangeReviewDialog.switchToWorktree')}
                          </Button>
                        )}
                      </div>
                    ))}
                    {candidate.kind === 'local' && (
                      <p>
                        {t('ui.branchCleanupCandidates.releaseWorktreeHint', { checkout: t('ui.commitGraphRefMenuActions.checkOutCommitOnlyDetachedHead') })}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
    </div>
  );
}
