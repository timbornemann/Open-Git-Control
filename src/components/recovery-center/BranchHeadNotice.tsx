import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { BranchHeadProblem } from '@/shared/ipc/branchRecovery';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import './branchRecovery.css';

export function branchProblemLabel(reason: BranchHeadProblem['reason'], t: CatalogTranslateFn): string {
  switch (reason) {
    case 'broken-ref':
      return t('ui.branchHeadNotice.branchReferenceDamaged');
    case 'missing-ref':
      return t('ui.branchHeadNotice.branchReferenceMissing');
    case 'missing-commit':
      return t('ui.branchHeadNotice.commitObjectMissing');
    case 'unverifiable':
      return t('ui.branchHeadNotice.couldNotVerifyBranchState');
  }
}

export function BranchHeadNotice({ problem, onOpen }: { problem: BranchHeadProblem; onOpen?: () => void }) {
  const { t } = useI18n();
  return (
    <section className="branch-head-notice" role="alert">
      <AlertTriangle size={17} aria-hidden="true" />
      <div>
        <strong>{branchProblemLabel(problem.reason, t)}</strong>
        {problem.ref && <code>{problem.ref}</code>}
        {problem.targetOid && <code>{problem.targetOid}</code>}
        {problem.detail && <small>{problem.detail}</small>}
        {onOpen && (
          <Button size="sm" onClick={onOpen}>
            {t('ui.branchHeadNotice.reviewRecovery')}
          </Button>
        )}
      </div>
    </section>
  );
}
