import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import type { InputDialogState } from './types';
import type { useAiCommit } from './useAiCommit';
import type { CommitMessageSource } from './useAiMessageGeneration';
import type { useCommitForm } from './useCommitForm';

type UseAiCommitMessageDialogParams = {
  aiCommit: ReturnType<typeof useAiCommit>;
  commitForm: ReturnType<typeof useCommitForm>;
  hasStagedChanges: boolean;
  setInputDialog: (dialog: InputDialogState | null) => void;
};

export const useAiCommitMessageDialog = ({ aiCommit, commitForm, hasStagedChanges, setInputDialog }: UseAiCommitMessageDialogParams) => {
  const { t } = useI18n();

  return useCallback(() => {
    const submit = async (source: CommitMessageSource, values: Record<string, string>) => {
      const apply = commitForm.captureMessageTarget();
      const message = await aiCommit.generateCommitMessage(source, values.notes || '');
      if (message) apply(message);
    };
    setInputDialog({
      title: t('ui.aiCommitMessageDialog.title'),
      message: t('ui.aiCommitMessageDialog.instructions'),
      fields: [
        {
          id: 'notes',
          label: t('ui.aiCommitMessageDialog.notes'),
          placeholder: t('generated.components.staging_area.useaicommitmessagedialog.e_g_fixed_login_error_validated_settings_added_tests_9243134e'),
          multiline: true,
          rows: 8,
          helperText: t('generated.components.staging_area.useaicommitmessagedialog.uses_the_central_ai_commit_message_settings_8fb636c2'),
        },
      ],
      contextItems: [],
      irreversible: false,
      consequences: t('generated.components.staging_area.useaicommitmessagedialog.only_fills_commit_title_and_description_03623172'),
      confirmLabel: t('ui.aiCommitMessageDialog.fromNotes'),
      canSubmit: (values) => Boolean(values.notes?.trim()),
      onSubmit: (values) => submit('notes', values),
      secondarySubmit: { label: t('ui.aiCommitMessageDialog.fromStaged'), disabled: !hasStagedChanges, onSubmit: (values) => submit('staged', values) },
    });
  }, [aiCommit, commitForm, hasStagedChanges, setInputDialog, t]);
};
