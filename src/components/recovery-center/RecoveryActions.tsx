import { AlertTriangle, ArrowRight, ChevronRight, GitBranch, GitCommitHorizontal, Loader2, RotateCcw } from 'lucide-react';
import { Button, TextField } from '@/components/ui';
import { useI18n } from '@/i18n';
import { formatRecoveryDate, getRecoveryActionLabel, getRecoveryDescription } from './recoveryCenterUtils';
import type { RecoveryCenterState } from './useRecoveryCenter';
import { RecoveryNotice } from './RecoveryNotice';

export function RecoveryActions({ state }: { state: RecoveryCenterState }) {
  const { locale, t } = useI18n();
  const {
    selected,
    branchName,
    setBranchName,
    branchNameTouched,
    setBranchNameTouched,
    branchNameError,
    isBusy,
    pendingAction,
    runAction,
    runDangerAware,
    createRecoveryBranch,
    actionIssue,
    successMessage,
  } = state;
  if (!selected) return null;
  const description = getRecoveryDescription(selected, t);
  const contextItems = [
    { label: t('ui.recoveryActions.selectedState'), value: description },
    { label: t('ui.recoveryActions.commit'), value: selected.abbrevHash },
  ];
  return (
    <div className="recovery-center__detail-content" data-tutorial="recovery-detail" data-recovery-hash={selected.hash}>
      <header className="recovery-center__selection">
        <span className="recovery-center__eyebrow">{getRecoveryActionLabel(selected, t)}</span>
        <h2>{description}</h2>
        <div className="recovery-center__selection-meta">
          <code>{selected.abbrevHash}</code>
          <time dateTime={selected.date}>{formatRecoveryDate(selected.date, locale)}</time>
        </div>
        <details className="recovery-center__git-details" data-tutorial="recovery-git-details">
          <summary>
            <ChevronRight size={12} aria-hidden="true" />
            {t('ui.recoveryActions.gitDetails')}
          </summary>
          <dl>
            <dt>{t('ui.recoveryActions.reference')}</dt>
            <dd>
              <code data-tutorial="recovery-reference">{selected.selector}</code>
            </dd>
            <dt>{t('ui.recoveryActions.commit')}</dt>
            <dd>
              <code data-tutorial="recovery-full-hash">{selected.hash}</code>
            </dd>
            <dt>{t('ui.recoveryActions.gitAction')}</dt>
            <dd data-tutorial="recovery-git-action">{selected.subject}</dd>
          </dl>
        </details>
      </header>

      <section className="recovery-center__action-section" aria-labelledby="recovery-action-title">
        <h2 id="recovery-action-title">
          <span className="recovery-center__step">2</span>
          {t('ui.recoveryActions.continueOnANewBranch')}
        </h2>
        <p className="recovery-center__description" data-tutorial="recovery-branch-purpose">
          {t('ui.recoveryActions.createsALocalBranchAtTheSelected')}
        </p>
        <div className="recovery-center__branch-preview" data-tutorial="recovery-branch-preview" aria-hidden="true">
          <GitCommitHorizontal size={17} />
          <code>{selected.abbrevHash}</code>
          <ArrowRight size={15} />
          <GitBranch size={17} />
          <span>{branchName.trim() || t('ui.recoveryActions.newBranch')}</span>
        </div>
        <form className="recovery-center__branch-form" onSubmit={createRecoveryBranch}>
          <label htmlFor="recovery-branch-name">{t('ui.recoveryActions.newBranchName')}</label>
          <div className="recovery-center__branch-controls">
            <TextField
              data-tutorial="recovery-branch-name"
              id="recovery-branch-name"
              value={branchName}
              onChange={(event) => setBranchName(event.target.value)}
              onBlur={() => setBranchNameTouched(true)}
              aria-invalid={branchNameTouched && Boolean(branchNameError)}
              aria-describedby="recovery-branch-help"
              disabled={isBusy}
              autoComplete="off"
              spellCheck={false}
            />
            <Button
              data-tutorial="recovery-create-branch"
              type="submit"
              size="md"
              variant="primary"
              icon={pendingAction === 'branch' ? <Loader2 size={14} className="spin" /> : <GitBranch size={14} />}
              disabled={isBusy || Boolean(branchNameError)}
            >
              {pendingAction === 'branch' ? t('ui.recoveryActions.recovering') : t('ui.recoveryActions.createBranchOpen')}
            </Button>
          </div>
          <p
            id="recovery-branch-help"
            className={`recovery-center__field-message${branchNameTouched && branchNameError ? ' recovery-center__field-message--error' : ''}`}
            role={branchNameTouched && branchNameError ? 'alert' : undefined}
          >
            {branchNameTouched && branchNameError
              ? branchNameError === 'empty'
                ? t('ui.recoveryActions.enterABranchName')
                : t('ui.recoveryActions.useAValidGitBranchNameWithout')
              : t('ui.recoveryActions.youCanRenameItLater')}
          </p>
        </form>
        <RecoveryNotice issue={actionIssue} message={successMessage} />
        <p className="recovery-center__commit-note" data-tutorial="recovery-commit-note">
          {t('ui.recoveryActions.recoveryUsesSavedCommitsUncommittedFileChanges')}
        </p>
      </section>

      <details className="recovery-center__advanced" data-tutorial="recovery-advanced">
        <summary>
          <ChevronRight size={14} aria-hidden="true" />
          <span>{t('ui.recoveryActions.moreRecoveryOptions')}</span>
          <small>{t('ui.recoveryActions.inspectOrReset')}</small>
        </summary>
        <div className="recovery-center__advanced-action">
          <GitCommitHorizontal size={18} aria-hidden="true" />
          <div>
            <h3>{t('ui.recoveryActions.inspectThisState')}</h3>
            <p>{t('ui.recoveryActions.opensThisCommitSFilesWithoutA')}</p>
          </div>
          <Button
            data-tutorial="recovery-inspect"
            size="sm"
            disabled={isBusy}
            onClick={() =>
              runDangerAware({
                title: t('ui.recoveryActions.openThisStateWithoutABranch'),
                message: t('ui.recoveryActions.yourWorkingFilesSwitchToTheSelected'),
                confirmLabel: t('ui.recoveryActions.openState'),
                irreversible: false,
                consequences: t('ui.recoveryActions.yourBranchesArePreservedCreateABranch'),
                contextItems,
                run: () =>
                  runAction('checkout', ['checkout', selected.hash], t('ui.recoveryActions.openedCommitAbbrevHash', { abbrevHash: selected.abbrevHash })),
              })
            }
          >
            {pendingAction === 'checkout' ? <Loader2 size={13} className="spin" /> : t('ui.recoveryActions.inspectState')}
          </Button>
        </div>
        <div className="recovery-center__advanced-action recovery-center__advanced-action--danger">
          <RotateCcw size={18} aria-hidden="true" />
          <div>
            <h3>{t('ui.recoveryActions.resetCurrentBranch')}</h3>
            <p>{t('ui.recoveryActions.movesTheCurrentBranchToThisCommit')}</p>
            <small>{t('ui.recoveryActions.gitHardReset')}</small>
          </div>
          <Button
            data-tutorial="recovery-reset"
            size="sm"
            variant="danger"
            icon={pendingAction === 'reset' ? <Loader2 size={13} className="spin" /> : <AlertTriangle size={13} />}
            disabled={isBusy}
            onClick={() =>
              runDangerAware({
                title: t('ui.recoveryActions.resetCurrentBranch2'),
                message: t('ui.recoveryActions.theCurrentBranchAndYourWorkingFiles'),
                confirmLabel: t('ui.recoveryActions.resetBranch'),
                irreversible: true,
                consequences: t('ui.recoveryActions.uncommittedChangesToTrackedFilesIncludingStaged'),
                contextItems,
                run: () =>
                  runAction(
                    'reset',
                    ['reset', '--hard', selected.hash],
                    t('ui.recoveryActions.repositoryWasResetToAbbrevHash', { abbrevHash: selected.abbrevHash }),
                  ),
              })
            }
          >
            {t('ui.recoveryActions.reset')}
          </Button>
        </div>
      </details>
    </div>
  );
}
