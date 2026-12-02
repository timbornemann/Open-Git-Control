import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import type { BranchChangeResult } from '@/shared/ipc/branchChange';
import { branchChangeText } from './branchChangeText';
import { AlertTriangle, Archive, CheckCircle2, RotateCcw, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import './branch-change.css';

export function BranchChangeOutcome({ result, onRestore, onConflicts }: { result: BranchChangeResult; onRestore(): void; onConflicts(): void }) {
  const { t } = useI18n();
  const needsReview = Boolean(result.error || result.conflicts.length || (!result.restored && !result.switched));
  const Icon = needsReview ? AlertTriangle : CheckCircle2;
  const status = result.conflicts.length
    ? t('ui.branchChangeOutcome.restorationHasConflictsResolveTheAffectedFiles')
    : result.restored
      ? t('ui.branchChangeOutcome.changesAndStagedStateRestored')
      : result.switched && !result.error
        ? t('ui.branchChangeOutcome.branchSwitchedChangesAreParked')
        : t('ui.branchChangeOutcome.reviewIsNeededTheBackupIsRetained');
  return (
    <div className="branch-change-outcome">
      <p
        className={`branch-change-outcome-summary${needsReview ? ' branch-change-outcome-summary--warning' : ''}`}
        role="status"
        data-tutorial="branch-change-result"
        data-branch-change-restored={result.restored}
        data-branch-change-switched={result.switched}
      >
        <Icon size={20} aria-hidden="true" />
        {status}
      </p>
      {result.session && (
        <p className="branch-change-saved-hint">
          <Archive size={15} aria-hidden="true" />
          <RichMessage
            messageKey="ui.branchChangeOutcome.stashName"
            values={{ name: result.session.name, revision: <code>{result.session.stashOid?.slice(0, 12)}</code> }}
          />
        </p>
      )}
      {result.error && (
        <p className="branch-change-block" role="status">
          {branchChangeText(result.error, t)}
        </p>
      )}
      {(result.session?.currentBranch || result.session?.currentHead) && (
        <p>
          {t('ui.branchChangeOutcome.currentlyCheckedOut')} <code>{result.session.currentBranch || result.session.currentHead}</code>
        </p>
      )}
      {result.conflicts.length > 0 && (
        <>
          <ul className="branch-change-conflict-files">
            {result.conflicts.map((file) => (
              <li key={file}>
                <code>{file}</code>
              </li>
            ))}
          </ul>
          <Button variant="primary" icon={<Wrench size={14} aria-hidden="true" />} onClick={onConflicts}>
            {t('ui.branchChangeOutcome.resolveConflicts')}
          </Button>
        </>
      )}
      {result.session && (
        <Button icon={<RotateCcw size={14} aria-hidden="true" />} onClick={onRestore}>
          {t('ui.branchChangeOutcome.reviewRestoration')}
        </Button>
      )}
    </div>
  );
}
