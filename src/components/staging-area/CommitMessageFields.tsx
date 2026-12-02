import { useId, useRef } from 'react';
import { ActionRequirementHelp } from '@/components/ui/ActionRequirement';
import { useI18n } from '@/i18n';
import { COMMIT_TYPES, type CommitType } from './commitSubject';
import type { useCommitForm } from './useCommitForm';

type Props = {
  commitForm: ReturnType<typeof useCommitForm>;
  disabled: boolean;
  hasOpenConflicts: boolean;
  titleRequirement: string | null;
  titleHintId: string;
};

export const CommitMessageFields = ({ commitForm, disabled, hasOpenConflicts, titleRequirement, titleHintId }: Props) => {
  const { t } = useI18n();
  const fieldId = useId();
  const messageField = useRef<HTMLTextAreaElement>(null);
  const subject = commitForm.commitSubject;
  const typeLabels: Record<Exclude<CommitType, ''>, string> = {
    feat: t('ui.commitMessageFields.newFeature'),
    fix: t('ui.commitMessageFields.bugFix'),
    docs: t('ui.commitMessageFields.documentation'),
    perf: t('ui.commitMessageFields.performance'),
    add: t('ui.commitMessageFields.addition'),
    refactor: t('ui.commitMessageFields.refactoring'),
    style: t('ui.commitMessageFields.formatting'),
    test: t('ui.commitMessageFields.tests'),
    build: t('ui.commitMessageFields.build'),
    ci: t('ui.commitMessageFields.automation'),
    chore: t('ui.commitMessageFields.maintenance'),
    revert: t('ui.commitMessageFields.revert'),
    remove: t('ui.commitMessageFields.removal'),
  };

  return (
    <div className="staging-commit-fields">
      <div className="staging-commit-title-field">
        <div className="staging-commit-subject">
          <label className="staging-commit-field" htmlFor={`${fieldId}-type`}>
            <span>{t('ui.commitMessageFields.type')}</span>
            <select
              data-tutorial="commit-type"
              id={`${fieldId}-type`}
              className="staging-commit-control"
              value={subject.type}
              title={subject.type ? typeLabels[subject.type] : t('ui.commitMessageFields.commitWithoutAType')}
              onChange={(event) => commitForm.setCommitSubject({ type: event.target.value as CommitType })}
              disabled={disabled}
            >
              <option value="" title={t('ui.commitMessageFields.commitWithoutAType')}>
                {t('ui.commitMessageFields.default')}
              </option>
              {COMMIT_TYPES.map((type) => (
                <option key={type} value={type} title={typeLabels[type]}>
                  {type}
                </option>
              ))}
            </select>
          </label>
          <label className="staging-commit-field" htmlFor={`${fieldId}-scope`}>
            <span>{subject.type ? t('ui.commitMessageFields.scopeOptional') : t('ui.commitMessageFields.prefixOptional')}</span>
            <input
              data-tutorial="commit-prefix"
              id={`${fieldId}-scope`}
              className="staging-commit-control"
              placeholder={subject.type ? t('ui.commitMessageFields.eGBackend') : t('ui.commitMessageFields.textBeforeTheMessage')}
              value={subject.scope}
              onChange={(event) => commitForm.setCommitSubject({ scope: event.target.value })}
              disabled={disabled}
              spellCheck={false}
            />
          </label>
          <label className="staging-commit-field staging-commit-message-field" htmlFor={`${fieldId}-message`}>
            <span>{t('ui.commitMessageFields.message')}</span>
            <textarea
              data-tutorial="commit-message"
              ref={messageField}
              id={`${fieldId}-message`}
              className="staging-commit-control staging-commit-input staging-commit-message"
              aria-describedby={titleRequirement ? titleHintId : undefined}
              placeholder={
                hasOpenConflicts
                  ? t('generated.components.staging_area.stagingcommitpanel.resolve_conflicts_then_commit_507014dd')
                  : t('ui.commitMessageFields.whatChanged')
              }
              value={subject.message}
              onChange={(event) => commitForm.setCommitSubject({ message: event.target.value })}
              disabled={disabled}
              rows={1}
            />
          </label>
        </div>
        {commitForm.commitMsg.trim() && (subject.type || subject.scope.trim()) && (
          <div className="staging-commit-preview">
            <span>{t('ui.commitMessageFields.preview')}</span>
            <code>{commitForm.commitMsg}</code>
          </div>
        )}
        <ActionRequirementHelp id={titleHintId} reason={titleRequirement} remedy={{ onClick: () => messageField.current?.focus() }} />
      </div>
      <label className="staging-commit-field" htmlFor={`${fieldId}-description`}>
        <span>{t('ui.commitMessageFields.descriptionOptional')}</span>
        <textarea
          data-tutorial="commit-description"
          id={`${fieldId}-description`}
          className="staging-commit-input staging-commit-description"
          placeholder={t('ui.commitMessageFields.additionalContextForTheseChanges')}
          value={commitForm.commitDescription}
          onChange={(event) => commitForm.setCommitDescription(event.target.value)}
          disabled={disabled}
          rows={2}
        />
      </label>
    </div>
  );
};
