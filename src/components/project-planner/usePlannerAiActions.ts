import { useCallback, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { ConfirmDialogState } from '@/app/state/contracts';
import { getCommitFormDraft, updateCommitFormDraft } from '@/components/staging-area/commitFormDraft';
import { useI18n } from '@/i18n';
import { aiClient } from '@/services/aiClient';
import type { AppSettingsDto } from '@/types/appDtos';
import type { PlannerProject, PlannerItem } from '@/types/projectPlanner';
import { activePlannerBranch } from '@/shared/plannerWork';
import { copyTextToClipboard } from '@/utils/clipboard';
import { openStagingCommitArea } from '@/utils/layoutPreferences';
import { buildPlannerAgentPrompt, buildPlannerCommitNotes, sortPlannerPromptItemsByPriority, type PlannerPromptItem } from '@/utils/plannerAiPrompts';

export type PlannerCommitMessageItem = PlannerPromptItem & {
  projectId?: string;
  references?: PlannerItem['references'];
  id?: string;
  persistedStatus?: PlannerPromptItem['status'];
};

type UsePlannerAiActionsParams = {
  project: PlannerProject | null;
  settings: AppSettingsDto;
  activateRepositoryProject: (repoPath: string) => Promise<boolean>;
  markItemsDone: (items: PlannerCommitMessageItem[]) => Promise<void>;
  notify: (message: string, isError: boolean) => void;
  setConfirmDialog: Dispatch<SetStateAction<ConfirmDialogState | null>>;
};

export const usePlannerAiActions = ({ project, settings, activateRepositoryProject, markItemsDone, notify, setConfirmDialog }: UsePlannerAiActionsParams) => {
  const { t, locale } = useI18n();
  const [isAiCommitGenerating, setIsAiCommitGenerating] = useState(false);
  const isGeneratingRef = useRef(false);

  const copyPrompt = useCallback(
    async (items: PlannerPromptItem[]) => {
      if (!project || items.length === 0) return;
      const copied = await copyTextToClipboard(buildPlannerAgentPrompt({ project, items, language: settings.aiCommitMessageLanguage }));
      notify(copied ? t('ui.usePlannerAiActions.agentPromptCopied') : t('ui.usePlannerAiActions.couldNotCopyAgentPrompt'), !copied);
    },
    [notify, project, settings.aiCommitMessageLanguage, t],
  );

  const generateCommitMessage = useCallback(
    (items: PlannerCommitMessageItem[], confirmStatusAction = false) => {
      const repoPath = project?.repoPath;
      if (!project || !repoPath || items.length === 0 || isGeneratingRef.current) return;

      const run = async () => {
        if (isGeneratingRef.current) return;
        isGeneratingRef.current = true;
        setIsAiCommitGenerating(true);
        try {
          if (!aiClient.isAvailable()) {
            notify(t('ui.usePlannerAiActions.theAiFeatureIsCurrentlyUnavailable'), true);
            return;
          }

          const notes = buildPlannerCommitNotes({ project, items, language: settings.aiCommitMessageLanguage });
          const result = await aiClient.generateCommitMessage({ notes });
          if (!result.success) {
            notify(result.error || t('ui.usePlannerAiActions.couldNotCreateAiCommitMessage'), true);
            return;
          }

          const activated = await activateRepositoryProject(repoPath);
          if (!activated) return;

          updateCommitFormDraft(
            repoPath,
            {
              commitMsg: result.data.title,
              commitDescription: result.data.description || '',
            },
            settings.commitTemplate,
          );
          openStagingCommitArea();
          await markItemsDone(items);
          notify(t('ui.usePlannerAiActions.aiCommitMessageAddedToTheStaging'), false);
        } catch (error: unknown) {
          notify(error instanceof Error ? error.message : t('ui.usePlannerAiActions.couldNotCreateAiCommitMessage'), true);
        } finally {
          isGeneratingRef.current = false;
          setIsAiCommitGenerating(false);
        }
      };

      const draft = getCommitFormDraft(repoPath, settings.commitTemplate);
      const linkedCount = items.filter((item) => item.projectId && activePlannerBranch(item as PlannerItem)).length;
      const unlinkedCount = items.length - linkedCount;
      const hasDraft = Boolean(draft.commitMsg.trim() || draft.commitDescription.trim() || draft.subject.type || draft.subject.scope.trim());
      if (!confirmStatusAction && !hasDraft) {
        void run();
        return;
      }

      setConfirmDialog({
        variant: 'confirm',
        title: confirmStatusAction ? t('ui.usePlannerAiActions.createCommitMessageAndCompleteItems') : t('ui.usePlannerAiActions.replaceCommitDraft'),
        message: confirmStatusAction
          ? t('ui.usePlannerAiActions.aSharedAiCommitMessageWillBe', {
              count: items.length,
              value: items.length.toLocaleString(locale),
              unlinked: t('ui.usePlannerAiActions.unlinkedItems', { count: unlinkedCount, value: unlinkedCount.toLocaleString(locale) }),
              linked: t('ui.usePlannerAiActions.linkedItems', { count: linkedCount, value: linkedCount.toLocaleString(locale) }),
            })
          : t('ui.usePlannerAiActions.theStagingViewAlreadyContainsACommit'),
        contextItems: [
          ...(confirmStatusAction
            ? [
                { label: t('ui.usePlannerAiActions.project'), value: project.name },
                { label: t('ui.usePlannerAiActions.affectedItems'), value: items.map((item) => item.title).join(', ') },
              ]
            : []),
          ...(hasDraft
            ? [
                {
                  label: t('ui.usePlannerAiActions.currentTitle'),
                  value:
                    draft.commitMsg ||
                    (draft.subject.type
                      ? `${draft.subject.type}${draft.subject.scope ? `(${draft.subject.scope})` : ''}: …`
                      : t('ui.usePlannerAiActions.descriptionOnly')),
                },
              ]
            : []),
        ],
        irreversible: false,
        consequences: hasDraft ? t('ui.usePlannerAiActions.theExistingCommitDraftWillBeReplaced') : t('ui.usePlannerAiActions.theAiMessageWillBeAddedTo'),
        confirmLabel: confirmStatusAction
          ? linkedCount
            ? t('ui.usePlannerAiActions.generateAndCompleteUnlinkedItems')
            : t('ui.usePlannerAiActions.generateAndMarkAsDone')
          : t('ui.usePlannerAiActions.createAiMessage'),
        onConfirm: run,
      });
    },
    [activateRepositoryProject, markItemsDone, notify, project, setConfirmDialog, settings.aiCommitMessageLanguage, settings.commitTemplate, locale, t],
  );

  return {
    copyItemPrompt: (item: PlannerPromptItem) => copyPrompt([item]),
    copyStatusPrompt: (items: PlannerPromptItem[]) => copyPrompt(sortPlannerPromptItemsByPriority(items)),
    generateCommitMessageForItem: (item: PlannerCommitMessageItem) => generateCommitMessage([item]),
    generateCommitMessageForStatus: (items: PlannerCommitMessageItem[]) => generateCommitMessage(items, true),
    isAiCommitGenerating,
  };
};
