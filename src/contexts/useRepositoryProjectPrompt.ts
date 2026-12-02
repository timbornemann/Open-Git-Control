import type { CatalogTranslateFn } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import type { ConfirmDialogState } from '@/app/state/contracts';
import type { PlannerProject } from '@/types/projectPlanner';
import { normalizeRepoPathKey } from '@/utils/repoPath';

type UseRepositoryProjectPromptParams = {
  activeRepo: string | null;
  plannerActive: boolean;
  projects: PlannerProject[];
  loading: boolean;
  error: string | null;
  setConfirmDialog: (state: ConfirmDialogState | null) => void;
  t: CatalogTranslateFn;
  onConfirmRepositoryProject: (repoPath: string) => Promise<boolean>;
};

const repoKey = normalizeRepoPathKey;

export const useRepositoryProjectPrompt = ({
  activeRepo,
  plannerActive,
  projects,
  loading,
  error,
  setConfirmDialog,
  t,
  onConfirmRepositoryProject,
}: UseRepositoryProjectPromptParams) => {
  const [plannerEntry, setPlannerEntry] = useState({ id: 0, repoPath: null as string | null });
  const plannerEntryIdRef = useRef(0);
  const wasPlannerActiveRef = useRef(false);
  const promptedPlannerEntryRef = useRef(0);
  const repositoryPromptOpenEntryRef = useRef(0);

  useEffect(() => {
    if (!plannerActive) {
      if (repositoryPromptOpenEntryRef.current) {
        setConfirmDialog(null);
        repositoryPromptOpenEntryRef.current = 0;
      }
      wasPlannerActiveRef.current = false;
      return;
    }
    if (wasPlannerActiveRef.current) return;
    wasPlannerActiveRef.current = true;
    setPlannerEntry({ id: ++plannerEntryIdRef.current, repoPath: activeRepo });
  }, [activeRepo, plannerActive, setConfirmDialog]);

  useEffect(() => {
    if (!plannerActive || !plannerEntry.id || !plannerEntry.repoPath || loading || error) return;
    const hasRepositoryProject = projects.some((project) => project.repoPath && repoKey(project.repoPath) === repoKey(plannerEntry.repoPath!));
    if (hasRepositoryProject) {
      // Planning data can arrive after the prompt was opened, for example when a
      // pull brings a committed planning file. Never offer to create data that
      // already exists.
      if (repositoryPromptOpenEntryRef.current === plannerEntry.id) {
        repositoryPromptOpenEntryRef.current = 0;
        setConfirmDialog(null);
      }
      return;
    }
    if (promptedPlannerEntryRef.current === plannerEntry.id) return;

    const { id: entryId, repoPath } = plannerEntry;
    promptedPlannerEntryRef.current = entryId;
    repositoryPromptOpenEntryRef.current = entryId;
    setConfirmDialog({
      variant: 'confirm',
      title: t('ui.useRepositoryProjectPrompt.addRepositoryToProjectPlanning'),
      message: t('ui.useRepositoryProjectPrompt.thisRepositoryDoesNotHaveAPlanning'),
      contextItems: [{ label: t('ui.useRepositoryProjectPrompt.repository'), value: repoPath }],
      irreversible: false,
      consequences: t('ui.useRepositoryProjectPrompt.noPlanningProjectWillBeCreatedWithout'),
      confirmLabel: t('ui.useRepositoryProjectPrompt.addProject'),
      onConfirm: async () => {
        repositoryPromptOpenEntryRef.current = 0;
        await onConfirmRepositoryProject(repoPath);
      },
      onCancel: () => {
        if (repositoryPromptOpenEntryRef.current === entryId) {
          repositoryPromptOpenEntryRef.current = 0;
        }
      },
    });
  }, [error, loading, onConfirmRepositoryProject, plannerActive, plannerEntry, projects, setConfirmDialog, t]);
};
