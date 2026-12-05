import { Shield } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { BranchCleanupInspection } from '@/shared/ipc/branchCleanup';
import { BranchCleanupCandidates } from './BranchCleanupCandidates';
import { canSelectForExtendedCleanup } from '@/shared/git/branchCleanupSelection';

type Props = {
  inspection: BranchCleanupInspection;
  selected: Set<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
  onSelectMerged: (kind: 'local' | 'server') => void;
  scope: 'local' | 'server' | null;
  onSelectScope: (scope: 'local' | 'server' | null) => void;
  onOpenWorktree: (path: string) => void;
};
export function BranchCleanupGroups({ inspection, selected, disabled, onToggle, onSelectMerged, scope, onSelectScope, onOpenWorktree }: Props) {
  const { t, locale } = useI18n();
  const kept = inspection.candidates.filter((candidate) => candidate.blocks.length);
  const manual = inspection.candidates.filter((candidate) => candidate.kind === 'local' && candidate.classification === 'other' && !candidate.blocks.length);
  const choices = { targets: inspection.targets, repoPath: inspection.repoPath, selected, disabled, onToggle, onOpenWorktree };
  const scopes = (['local', 'server'] as const).filter((kind) =>
    inspection.candidates.some(
      (candidate) => candidate.kind === kind && (candidate.requiresForce || candidate.blocks.length) && canSelectForExtendedCleanup(candidate),
    ),
  );
  const scopeLabel = (kind: 'local' | 'server') => (kind === 'local' ? t('ui.branchCleanupGroups.extendedLocal') : t('ui.branchCleanupGroups.extendedRemote'));
  const scopeButtons = (
    <div className="branch-cleanup-modes">
      {scope && (
        <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onSelectScope(null)}>
          {t('ui.branchCleanupGroups.suggestions')}
        </Button>
      )}
      {scopes.map((kind) => (
        <Button key={kind} variant="secondary" size="sm" data-cleanup-scope={kind} disabled={disabled || scope === kind} onClick={() => onSelectScope(kind)}>
          {scopeLabel(kind)}
        </Button>
      ))}
    </div>
  );
  if (scope)
    return (
      <>
        {scopeButtons}
        <section className="branch-cleanup-group">
          <h3>{scopeLabel(scope)}</h3>
          <BranchCleanupCandidates {...choices} candidates={inspection.candidates.filter((candidate) => candidate.kind === scope)} extended />
        </section>
      </>
    );
  return (
    <>
      {scopes.length > 0 && scopeButtons}
      {(['local', 'server'] as const).map((kind) => {
        const candidates = inspection.candidates.filter(
          (candidate) => candidate.kind === kind && candidate.classification !== 'other' && !candidate.blocks.length,
        );
        return (
          <section key={kind} className="branch-cleanup-group">
            <div className="branch-cleanup-group-header">
              <h3>
                {t('ui.common.labelCount', {
                  label: kind === 'local' ? t('ui.branchCleanupGroups.localSuggestions') : t('ui.branchCleanupGroups.serverSuggestions'),
                  count: candidates.length.toLocaleString(locale),
                })}
              </h3>
              {candidates.some((candidate) => candidate.classification === 'merged') && (
                <Button variant="ghost" size="sm" data-cleanup-select-merged={kind} disabled={disabled} onClick={() => onSelectMerged(kind)}>
                  {t('ui.branchCleanupGroups.selectMerged')}
                </Button>
              )}
            </div>
            {!candidates.length ? (
              <p>{t('ui.branchCleanupGroups.noDeletableSuggestions')}</p>
            ) : (
              <BranchCleanupCandidates {...choices} candidates={candidates} />
            )}
          </section>
        );
      })}
      {manual.length > 0 && (
        <section className="branch-cleanup-group">
          <div className="branch-cleanup-group-header">
            <h3>{t('ui.branchCleanupGroups.manualReviewCount', { count: manual.length })}</h3>
          </div>
          <p>{t('ui.branchCleanupGroups.theseBranchesAreNotAutomaticSuggestionsYou')}</p>
          <BranchCleanupCandidates {...choices} candidates={manual} />
        </section>
      )}
      {kept.length > 0 && (
        <details className="branch-cleanup-kept">
          <summary>
            <Shield size={15} />
            {t('ui.branchCleanupGroups.blockedBranchCount', { count: kept.length })}
          </summary>
          <BranchCleanupCandidates {...choices} candidates={kept} />
        </details>
      )}
    </>
  );
}
