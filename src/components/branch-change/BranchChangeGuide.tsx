import { Archive, ArrowRight, ArrowRightLeft, Check, GitBranch, ShieldCheck } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { BranchChangeInspection } from '@/shared/ipc/branchChange';

export function BranchChangeRoute({ inspection }: { inspection: BranchChangeInspection }) {
  const { t } = useI18n();
  const target = inspection.target;
  return (
    <div className="branch-change-route">
      <div>
        <span>
          <GitBranch size={13} aria-hidden="true" />
          {t('ui.branchChangeGuide.currentBranch')}
        </span>
        <code>{inspection.sourceBranch || inspection.sourceHead.slice(0, 10)}</code>
      </div>
      {target && (
        <>
          <ArrowRight className="branch-change-route-arrow" size={19} aria-hidden="true" />
          <div>
            <span>
              {target.kind === 'create'
                ? t('ui.branchChangeGuide.newBranch')
                : target.kind === 'detached'
                  ? t('ui.branchChangeGuide.targetCommit')
                  : t('ui.branchChangeGuide.targetBranch')}
            </span>
            <code>{target.kind === 'detached' ? target.ref : target.branch}</code>
          </div>
        </>
      )}
    </div>
  );
}

export function BranchChangeSteps({ step }: { step: number }) {
  const { t } = useI18n();
  return (
    <ol className="branch-change-steps" aria-label={t('ui.branchChangeGuide.branchChangeSteps')}>
      {[t('ui.branchChangeGuide.reviewChanges'), t('ui.branchChangeGuide.chooseAction')].map((label, index) => (
        <li key={label} aria-current={index === step ? 'step' : undefined} className={index < step ? 'completed' : undefined}>
          <span>{index < step ? <Check size={12} aria-hidden="true" /> : index + 1}</span>
          {label}
        </li>
      ))}
    </ol>
  );
}

export function BranchChangeChoices() {
  const { t } = useI18n();
  return (
    <div className="branch-change-choices">
      <section className="branch-change-choice">
        <Archive size={19} aria-hidden="true" />
        <h4>{t('ui.branchChangeGuide.parkAndSwitch')}</h4>
        <p>{t('ui.branchChangeGuide.openTheTargetBranchWithoutTheseChanges')}</p>
      </section>
      <section className="branch-change-choice branch-change-choice--carry">
        <ArrowRightLeft size={19} aria-hidden="true" />
        <h4>{t('ui.branchChangeGuide.carryAndSwitch')}</h4>
        <p>{t('ui.branchChangeGuide.continueWorkingWithTheseChangesOnThe')}</p>
      </section>
      <p className="branch-change-saved-hint">
        <ShieldCheck size={14} aria-hidden="true" />
        {t('ui.branchChangeGuide.bothOptionsSaveStagedUnstagedAndNew')}
      </p>
    </div>
  );
}

export function BranchChangeGuide({ inspection, step, finished }: { inspection: BranchChangeInspection; step: number; finished: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <p className="branch-change-repository">{inspection.repoPath}</p>
      <BranchChangeRoute inspection={inspection} />
      {inspection.session && !finished && (
        <div className="branch-change-saved-entry">
          <Archive size={18} aria-hidden="true" />
          <div>
            <span>{t('ui.branchChangeGuide.savedWorkingState')}</span>
            <strong>{inspection.session.name}</strong>
            <small>
              {inspection.session.sourceBranch} · {new Date(inspection.session.createdAt).toLocaleString(t('ui.branchChangeGuide.sessionDateLocale'))}
            </small>
          </div>
        </div>
      )}
      {!inspection.session && !finished && <BranchChangeSteps step={step} />}
    </>
  );
}

export function BranchChangeFilesHeading({ inspection, restore }: { inspection: BranchChangeInspection; restore: boolean }) {
  const { t } = useI18n();
  return (
    <div className="branch-change-review-heading">
      <h4>{restore ? t('ui.branchChangeGuide.reviewSavedChanges') : t('ui.branchChangeGuide.uncommittedFiles', { count: inspection.files.length })}</h4>
      <p>{restore ? t('ui.branchChangeGuide.clickAFileToReviewTheSaved') : t('ui.branchChangeGuide.clickAFileToPreviewItAll')}</p>
    </div>
  );
}

export function BranchChangeReviewHint({ restore }: { restore: boolean }) {
  const { t } = useI18n();
  return (
    <p className="branch-change-saved-hint">
      <ShieldCheck size={14} aria-hidden="true" />
      {restore ? t('ui.branchChangeGuide.theBackupIsKeptUntilRestorationCompletes') : t('ui.branchChangeGuide.switchingStartsOnlyAfterYourChoiceIn')}
    </p>
  );
}
