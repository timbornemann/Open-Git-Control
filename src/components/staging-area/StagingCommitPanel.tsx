import { useI18n } from '@/i18n';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { useOpenSettingsGroup } from '@/hooks/useOpenSettingsGroup';
import { useId, useRef } from 'react';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { formatShortcut, getShortcutBinding } from '@/shared/keyboardShortcuts';
import { AiCommitPlan } from './AiCommitPlan';
import { CommitMessageFields } from './CommitMessageFields';
import type { GitStatusWithConflicts } from './types';
import type { useAiCommit } from './useAiCommit';
import type { useCommitForm } from './useCommitForm';
import type { useFileOperations } from './useFileOperations';
import { useCommitShortcut } from './useCommitShortcut';

type StagingCommitPanelProps = {
  repoPath?: string | null;
  status: GitStatusWithConflicts;
  fileOps: ReturnType<typeof useFileOperations>;
  commitForm: ReturnType<typeof useCommitForm>;
  aiCommit: ReturnType<typeof useAiCommit>;
  hasOpenConflicts: boolean;
  isCommitInputDisabled: boolean;
  aiConfigEnabled: boolean;
  aiCommitMessageStyleLabel: string;
  openAiCommitMessageDialog: () => void;
};

export const isAiAutoCommitDisabled = ({
  aiConfigEnabled,
  isMutating,
  isCommitting,
  isAiCommitting,
  isAiJobRunning,
  hasStatus,
}: {
  aiConfigEnabled: boolean;
  isMutating: boolean;
  isCommitting: boolean;
  isAiCommitting: boolean;
  isAiJobRunning: boolean;
  hasStatus: boolean;
}): boolean => !aiConfigEnabled || isMutating || isCommitting || isAiCommitting || isAiJobRunning || !hasStatus;

export const StagingCommitPanel: React.FC<StagingCommitPanelProps> = ({
  repoPath = null,
  status,
  fileOps,
  commitForm,
  aiCommit,
  hasOpenConflicts,
  isCommitInputDisabled,
  aiConfigEnabled,
  aiCommitMessageStyleLabel,
  openAiCommitMessageDialog,
}) => {
  const { t, language, locale } = useI18n();
  const shortcuts = useKeyboardShortcuts();
  const commitShortcut = formatShortcut(getShortcutBinding('commit', shortcuts), language, /Mac/i.test(navigator.platform)).join('+');
  const openSettings = useOpenSettingsGroup();
  const titleHintId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const busy = fileOps.isMutating || commitForm.isCommitting || aiCommit.isAiCommitting || aiCommit.isAiJobRunning;
  useCommitShortcut({
    panelRef,
    repoPath,
    disabled: isCommitInputDisabled || busy || hasOpenConflicts,
    hasMessage: Boolean(commitForm.commitMsg.trim()),
    commit: commitForm.handleCommit,
  });
  const titleRequirement =
    !busy && !hasOpenConflicts && status && (status.staged.length || commitForm.amendCommit) && !commitForm.commitMsg.trim()
      ? t('ui.stagingCommitPanel.enterCommitTitle')
      : null;
  const commitRequirement = busy
    ? null
    : hasOpenConflicts
      ? t('ui.stagingCommitPanel.resolveTheOpenConflictsFirst')
      : !status
        ? t('ui.stagingCommitPanel.repositoryStatusIsStillLoading')
        : null;
  const phaseLabels: Record<string, string> = {
    snapshot: t('ui.stagingCommitPanel.capturingChanges'),
    context: t('ui.stagingCommitPanel.analyzingContext'),
    grouping: t('ui.stagingCommitPanel.planningCommits'),
    validating: t('ui.stagingCommitPanel.validatingCommitPlan'),
    committing: t('ui.stagingCommitPanel.creatingCommits'),
    retry: t('ui.stagingCommitPanel.correctingPlan'),
    fallback: t('ui.stagingCommitPanel.preparingFallbackCommits'),
    done: t('ui.stagingCommitPanel.completed'),
    failed: t('ui.stagingCommitPanel.stopped'),
    cancelled: t('ui.stagingCommitPanel.cancelled'),
  };

  return (
    <div className="staging-commit-area" ref={panelRef}>
      <AiCommitPlan groups={aiCommit.aiGroups} />
      <CommitMessageFields
        commitForm={commitForm}
        disabled={isCommitInputDisabled}
        hasOpenConflicts={hasOpenConflicts}
        titleRequirement={titleRequirement}
        titleHintId={titleHintId}
      />
      <div className="staging-commit-bar">
        <div className="staging-commit-options">
          <span style={{ fontSize: '0.72rem', color: hasOpenConflicts ? 'var(--status-danger)' : 'var(--text-secondary)' }}>
            {hasOpenConflicts
              ? t('generated.components.staging_area.stagingcommitpanel.open_conflicts_block_commit_3da4f319')
              : commitShortcut || t('ui.stagingCommitPanel.noShortcut')}
          </span>
          <label
            data-tutorial="commit-amend"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.72rem',
              color: commitForm.amendCommit ? 'var(--status-warning)' : 'var(--text-secondary)',
              cursor: 'pointer',
            }}
            title={t('generated.components.staging_area.stagingcommitpanel.amend_last_commit_amend_commit_message_is_prefilled_auto_4ff19ec5')}
          >
            <input type="checkbox" checked={commitForm.amendCommit} onChange={(event) => commitForm.setAmendCommit(event.target.checked)} />
            {t('generated.components.staging_area.stagingcommitpanel.amend_47cd3979')}
          </label>
          <label
            data-tutorial="commit-signoff"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.72rem', color: 'var(--text-secondary)', cursor: 'pointer' }}
            title={t('generated.components.staging_area.stagingcommitpanel.append_signed_off_by_line_signoff_1c68660a')}
          >
            <input type="checkbox" checked={commitForm.signoffCommit} onChange={(event) => commitForm.setSignoffCommit(event.target.checked)} />
            {t('generated.components.staging_area.stagingcommitpanel.signoff_91e3b208')}
          </label>
        </div>
        {aiCommit.aiProgressMessage && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 0, maxWidth: '100%' }}>
            <span
              style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={aiCommit.aiProgressMessage}
            >
              {aiCommit.aiProgressMessage}
            </span>
            <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
              {[
                phaseLabels[aiCommit.aiPhase],
                aiCommit.aiGroupId !== null
                  ? t('ui.common.labelValue', { label: t('generated.components.staging_area.stagingcommitpanel.group_a3309056'), value: aiCommit.aiGroupId })
                  : null,
                aiCommit.aiGroupSize !== null
                  ? t('ui.counts.files', { count: aiCommit.aiGroupSize, value: aiCommit.aiGroupSize.toLocaleString(locale) })
                  : null,
              ]
                .filter(Boolean)
                .join(' | ')}
            </span>
            {(aiCommit.aiProcessedFiles !== null || aiCommit.aiRemainingFiles !== null || aiCommit.aiTotalCommits !== null) && (
              <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>
                {[
                  aiCommit.aiProcessedFiles !== null
                    ? t('ui.common.labelValue', {
                        label: t('generated.components.staging_area.stagingcommitpanel.processed_89e93a3d'),
                        value: aiCommit.aiProcessedFiles.toLocaleString(locale),
                      })
                    : null,
                  aiCommit.aiRemainingFiles !== null
                    ? t('ui.common.labelValue', {
                        label: t('generated.components.staging_area.stagingcommitpanel.remaining_b60fcb0b'),
                        value: aiCommit.aiRemainingFiles.toLocaleString(locale),
                      })
                    : null,
                  aiCommit.aiTotalCommits !== null
                    ? t('ui.common.labelValue', {
                        label: t('generated.components.staging_area.stagingcommitpanel.commits_6bfe0aa2'),
                        value: aiCommit.aiTotalCommits.toLocaleString(locale),
                      })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' | ')}
              </span>
            )}
            {aiCommit.aiLastCommit && (
              <span
                style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={aiCommit.aiLastCommit}
              >
                {t('ui.common.labelValue', {
                  label: t('generated.components.staging_area.stagingcommitpanel.last_commit_6e505570'),
                  value: aiCommit.aiLastCommit,
                })}
              </span>
            )}
          </div>
        )}
        <div className="staging-commit-actions">
          {(aiCommit.isAiCommitting || aiCommit.isAiJobRunning) && (
            <button
              className="staging-tool-btn danger"
              type="button"
              onClick={aiCommit.handleCancelAiAutoCommit}
              title={t('generated.components.staging_area.stagingcommitpanel.cancel_running_ai_auto_commit_76ac067a')}
            >
              {t('generated.components.confirm.cancel_035b7526')}
            </button>
          )}
          <button
            className="staging-tool-btn"
            type="button"
            onClick={openAiCommitMessageDialog}
            disabled={
              hasOpenConflicts || commitForm.isCommitting || aiCommit.isAiCommitting || aiCommit.isAiJobRunning || aiCommit.isAiMessageGenerating || !status
            }
            title={t('ui.stagingCommitPanel.generateCommitMessageFromNotesAiCommitMessageStyleLabel', { aiCommitMessageStyleLabel })}
          >
            {aiCommit.isAiMessageGenerating
              ? t('generated.components.staging_area.stagingcommitpanel.ai_generating_3587dac6')
              : t('generated.components.staging_area.stagingcommitpanel.ai_message_5546e8b1')}
          </button>
          <ActionRequirement
            reason={!busy && !aiConfigEnabled ? t('ui.stagingCommitPanel.aiAutoCommitIsTurnedOffIn') : null}
            remedy={
              openSettings
                ? { label: t('ui.stagingCommitPanel.configureAiAutoCommit'), onClick: () => openSettings({ tab: 'api', id: 'ai-automation' }) }
                : undefined
            }
          >
            <button
              className="staging-tool-btn"
              type="button"
              onClick={aiCommit.handleAiAutoCommit}
              disabled={isAiAutoCommitDisabled({
                aiConfigEnabled,
                isMutating: fileOps.isMutating,
                isCommitting: commitForm.isCommitting,
                isAiCommitting: aiCommit.isAiCommitting,
                isAiJobRunning: aiCommit.isAiJobRunning,
                hasStatus: Boolean(status),
              })}
              title={
                aiConfigEnabled
                  ? t('generated.components.staging_area.stagingcommitpanel.ai_decides_staging_commit_messages_automatically_97a774eb')
                  : t('generated.components.staging_area.stagingcommitpanel.enable_ai_auto_commit_in_settings_first_6a044c8d')
              }
              style={{ opacity: aiConfigEnabled ? 1 : 0.7 }}
            >
              {aiCommit.isAiCommitting || aiCommit.isAiJobRunning
                ? t('generated.components.staging_area.stagingcommitpanel.ai_is_working_2f3bf7e0')
                : t('generated.components.staging_area.stagingcommitpanel.ai_auto_commit_57e8ea6c')}
            </button>
          </ActionRequirement>
          <ActionRequirement reason={commitRequirement}>
            <button
              className="staging-commit-btn"
              aria-describedby={titleRequirement ? titleHintId : undefined}
              title={titleRequirement ?? undefined}
              onClick={commitForm.handleCommit}
              disabled={
                fileOps.isMutating ||
                hasOpenConflicts ||
                !commitForm.commitMsg.trim() ||
                commitForm.isCommitting ||
                aiCommit.isAiCommitting ||
                !status ||
                (status.staged.length === 0 && !commitForm.amendCommit)
              }
            >
              {hasOpenConflicts
                ? t('ui.stagingCommitPanel.conflicts')
                : commitForm.isCommitting
                  ? t('generated.components.staging_area.stagingcommitpanel.committing_1888ee3c')
                  : t('generated.components.commit_graph.commitgraph.commit_b9ec78bd')}
            </button>
          </ActionRequirement>
        </div>
      </div>
    </div>
  );
};
