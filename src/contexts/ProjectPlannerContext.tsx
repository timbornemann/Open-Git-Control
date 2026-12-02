import { formatTranslated } from '@/shared/formatTranslated';
import { useCachedResult } from '@/data/resourceHooks';
import { resourceKey, invalidateResources, withReadPriority } from '@/data/clientCache';
import { updateResource } from '@/data/queryClient';
import type { IpcResult } from '@/types/ipc';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { PlannerItem, PlannerItemInput, PlannerProject, PlannerProjectInput, ProjectPlannerData } from '@/types/projectPlanner';
import type { ConfirmDialogState } from '@/app/state/contracts';
import { useI18n } from '@/i18n';
import { plannerClient } from '@/services/plannerClient';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { useRepositoryProjectPrompt } from './useRepositoryProjectPrompt';

type PlannerProjectActionRequest = {
  requestId: number;
  projectId: string;
  action: 'create-item' | 'edit-project';
};

type ProjectPlannerContextValue = {
  data: ProjectPlannerData;
  selectedProject: PlannerProject | null;
  selectedProjectId: string | null;
  itemsForSelectedProject: PlannerItem[];
  createProjectRequestId: number;
  projectActionRequest: PlannerProjectActionRequest | null;
  loading: boolean;
  busy: boolean;
  error: string | null;
  requestCreateProject: () => void;
  requestCreateItem: (projectId: string) => void;
  requestEditProject: (projectId: string) => void;
  requestDeleteProject: (projectId: string) => void;
  requestDeleteItem: (itemId: string) => void;
  selectProject: (projectId: string) => void;
  createProject: (input: PlannerProjectInput) => Promise<PlannerProject | null>;
  createRepositoryProject: (repoPath: string) => Promise<PlannerProject | null>;
  updateProject: (projectId: string, input: Partial<PlannerProjectInput>) => Promise<boolean>;
  deleteProject: (projectId: string) => Promise<boolean>;
  createItem: (projectId: string, input: PlannerItemInput) => Promise<boolean>;
  updateItem: (itemId: string, input: Partial<PlannerItemInput>) => Promise<boolean>;
  deleteItem: (itemId: string) => Promise<boolean>;
  materializeProject: (projectId: string, parentDirectory: string, folderName: string) => Promise<boolean>;
  activateRepositoryProject: (repoPath: string) => Promise<boolean>;
  notify: (message: string, isError: boolean) => void;
  refresh: () => Promise<void>;
};

type ProjectPlannerProviderProps = {
  activeRepo: string | null;
  plannerActive: boolean;
  refreshSignal?: number;
  onRepositorySelected: (repoPath: string) => Promise<void>;
  onRepositoryMaterialized: (repoPath: string) => Promise<void>;
  onToast: (message: string, isError: boolean) => void;
  setConfirmDialog: (state: ConfirmDialogState | null) => void;
  children: React.ReactNode;
};

const EMPTY_DATA: ProjectPlannerData = { version: 1, projects: [], items: [] };
const ProjectPlannerContext = createContext<ProjectPlannerContextValue | null>(null);
const repoKey = normalizeRepoPathKey;

export const ProjectPlannerProvider: React.FC<ProjectPlannerProviderProps> = ({
  activeRepo,
  plannerActive,
  refreshSignal = 0,
  onRepositorySelected,
  onRepositoryMaterialized,
  onToast,
  setConfirmDialog,
  children,
}) => {
  const { t, tr } = useI18n();
  const cached = useCachedResult<IpcResult<ProjectPlannerData>>(resourceKey('planner', 'getData'));
  const data = cached.data?.success ? cached.data.data : EMPTY_DATA;
  const [selection, setSelection] = useState<{ repo: string | null; id: string | null } | null>(null);
  const setSelectedProjectId = useCallback((id: string | null) => setSelection({ repo: activeRepoRef.current, id }), []);
  const requestedProjectId = selection?.repo === activeRepo ? selection.id : null;
  const selectedProjectId =
    data.projects.find((project) => project.id === requestedProjectId)?.id ||
    data.projects.find((project) => activeRepo && project.repoPath && repoKey(project.repoPath) === repoKey(activeRepo))?.id ||
    data.projects[0]?.id ||
    null;
  const [initialLoadFinished, setInitialLoadFinished] = useState(false);
  const loading = !cached.data && !initialLoadFinished;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createProjectRequestId, setCreateProjectRequestId] = useState(0);
  const [projectActionRequest, setProjectActionRequest] = useState<PlannerProjectActionRequest | null>(null);
  const refreshRequestGenerationRef = useRef(0);
  const projectActionRequestIdRef = useRef(0);
  const activeRepoRef = useRef(activeRepo);
  const plannerActiveRef = useRef(plannerActive);
  const hostCallbacksRef = useRef({ onRepositorySelected, onRepositoryMaterialized, onToast, setConfirmDialog });
  activeRepoRef.current = activeRepo;
  plannerActiveRef.current = plannerActive;
  hostCallbacksRef.current = { onRepositorySelected, onRepositoryMaterialized, onToast, setConfirmDialog };
  useEffect(() => {
    refreshRequestGenerationRef.current += 1;
    setSelectedProjectId(null);
  }, [activeRepo, setSelectedProjectId]);

  const refreshData = useCallback(async (): Promise<boolean> => {
    const requestGeneration = refreshRequestGenerationRef.current + 1;
    refreshRequestGenerationRef.current = requestGeneration;
    if (!plannerClient.isAvailable()) {
      throw new Error('Die Projektplanung ist im laufenden App-Prozess noch nicht verfuegbar. Bitte Open-Git-Control neu starten.');
    }
    try {
      const result = await plannerClient.getData();
      if (requestGeneration !== refreshRequestGenerationRef.current) return false;
      if (!result.success) {
        throw new Error(result.error);
      }
      updateResource(resourceKey('planner', 'getData'), result);
      setError(null);
      return true;
    } catch (refreshError) {
      if (requestGeneration !== refreshRequestGenerationRef.current) return false;
      const message = refreshError instanceof Error ? refreshError.message : String(refreshError);
      setError(message);
      throw refreshError;
    }
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    invalidateResources('planner');
    await refreshData();
  }, [refreshData]);
  useEffect(() => {
    const load = async () => {
      try {
        await withReadPriority(refreshData, 'startup');
      } catch (error) {
        hostCallbacksRef.current.onToast(error instanceof Error ? error.message : String(error), true);
      } finally {
        setInitialLoadFinished(true);
      }
    };
    void load();
  }, [refreshData]);

  useEffect(() => {
    if (!plannerClient.isAvailable()) return;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: () => void = () => {};
    try {
      unsubscribe = plannerClient.onDataChanged(() => {
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => {
          refreshTimer = null;
          void refresh().catch((error) => {
            hostCallbacksRef.current.onToast(error instanceof Error ? error.message : String(error), true);
          });
        }, 25);
      });
    } catch {
      // A renderer kept alive across a development preload rebuild may not yet
      // expose the event. The regular refresh path remains available.
      return;
    }
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, [refresh]);

  useEffect(() => {
    if (!refreshSignal) return;
    void refresh().catch((error) => {
      hostCallbacksRef.current.onToast(error instanceof Error ? error.message : String(error), true);
    });
  }, [refresh, refreshSignal]);

  const runMutation = useCallback(
    async <T,>(operation: () => Promise<{ success: true; data: T } | { success: false; error: string }>): Promise<T | null> => {
      refreshRequestGenerationRef.current += 1;
      setBusy(true);
      setError(null);
      try {
        const result = await operation();
        if (!result.success) {
          setError(result.error);
          hostCallbacksRef.current.onToast(result.error, true);
          return null;
        }
        try {
          await refresh();
        } catch (refreshError) {
          const message = refreshError instanceof Error ? refreshError.message : String(refreshError);
          // The write succeeded. Report the refresh problem without turning
          // the mutation into a false failure that users may retry.
          hostCallbacksRef.current.onToast(
            formatTranslated(tr, 'Aenderung gespeichert, Aktualisierung fehlgeschlagen: {0}', 'Change saved, but refresh failed: {0}', message),
            true,
          );
        }
        return result.data;
      } catch (mutationError) {
        const message = mutationError instanceof Error ? mutationError.message : String(mutationError);
        setError(message);
        hostCallbacksRef.current.onToast(message, true);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refresh, tr],
  );

  const createRepositoryProject = useCallback(
    async (repoPath: string): Promise<PlannerProject | null> => {
      if (!plannerClient.isAvailable()) {
        const message = 'Die Projektplanung ist im laufenden App-Prozess noch nicht verfuegbar. Bitte Open-Git-Control neu starten.';
        setError(message);
        hostCallbacksRef.current.onToast(message, true);
        return null;
      }
      return runMutation(() => plannerClient.ensureRepositoryProject(repoPath));
    },
    [runMutation],
  );
  const confirmRepositoryProject = useCallback(
    async (repoPath: string) => {
      if (!plannerActiveRef.current || !activeRepoRef.current || repoKey(activeRepoRef.current) !== repoKey(repoPath)) return false;

      const project = await createRepositoryProject(repoPath);
      if (!project) return false;
      if (plannerActiveRef.current && activeRepoRef.current && repoKey(activeRepoRef.current) === repoKey(repoPath)) {
        setSelectedProjectId(project.id);
      }
      return true;
    },
    [createRepositoryProject, setSelectedProjectId],
  );

  useRepositoryProjectPrompt({
    activeRepo,
    plannerActive,
    projects: data.projects,
    loading: loading || !initialLoadFinished,
    error,
    setConfirmDialog: hostCallbacksRef.current.setConfirmDialog,
    tr,
    onConfirmRepositoryProject: confirmRepositoryProject,
  });
  const createProject = useCallback(
    async (input: PlannerProjectInput) => {
      if (!plannerClient.isAvailable()) {
        const message = 'Die Projektplanung ist im laufenden App-Prozess noch nicht verfuegbar. Bitte Open-Git-Control neu starten.';
        setError(message);
        hostCallbacksRef.current.onToast(message, true);
        return null;
      }
      const project = await runMutation(() => plannerClient.createProject(input));
      if (project) setSelectedProjectId(project.id);
      return project;
    },
    [runMutation, setSelectedProjectId],
  );

  const updateProject = useCallback(
    async (projectId: string, input: Partial<PlannerProjectInput>) => {
      if (!plannerClient.isAvailable()) return false;
      return Boolean(await runMutation(() => plannerClient.updateProject(projectId, input)));
    },
    [runMutation],
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      if (!plannerClient.isAvailable()) return false;
      const result = await runMutation(() => plannerClient.deleteProject(projectId));
      return Boolean(result);
    },
    [runMutation],
  );

  const createItem = useCallback(
    async (projectId: string, input: PlannerItemInput) => {
      if (!plannerClient.isAvailable()) return false;
      return Boolean(await runMutation(() => plannerClient.createItem(projectId, input)));
    },
    [runMutation],
  );

  const updateItem = useCallback(
    async (itemId: string, input: Partial<PlannerItemInput>) => {
      if (!plannerClient.isAvailable()) return false;
      return Boolean(await runMutation(() => plannerClient.updateItem(itemId, input)));
    },
    [runMutation],
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      if (!plannerClient.isAvailable()) return false;
      return Boolean(await runMutation(() => plannerClient.deleteItem(itemId)));
    },
    [runMutation],
  );

  const requestDeleteProject = useCallback(
    (projectId: string) => {
      const project = data.projects.find((candidate) => candidate.id === projectId);
      if (!project) return;
      const itemCount = data.items.filter((item) => item.projectId === projectId).length;
      const isPlannedProject = project.kind === 'planned';

      hostCallbacksRef.current.setConfirmDialog({
        variant: 'danger',
        title: isPlannedProject
          ? t('generated.contexts.projectplannercontext.delete_project_idea_9116ddf5')
          : t('generated.contexts.projectplannercontext.delete_planning_data_fa92b687'),
        message: isPlannedProject
          ? t('generated.contexts.projectplannercontext.the_future_project_and_all_related_ideas_will_be_removed_b6147253')
          : t('generated.contexts.projectplannercontext.the_planning_data_will_be_removed_the_repository_and_its_64f80fc8'),
        contextItems: [
          { label: t('generated.contexts.projectplannercontext.project_fc877701'), value: project.name },
          { label: t('generated.contexts.projectplannercontext.items_334c7d10'), value: String(itemCount) },
        ],
        irreversible: true,
        consequences: t('generated.contexts.projectplannercontext.deleted_planning_data_cannot_be_restored_c65a170b'),
        confirmLabel: isPlannedProject
          ? t('generated.components.project_planner.plannerdialogs.delete_project_idea_b471802f')
          : t('generated.components.project_planner.plannerdialogs.delete_planning_data_2c761284'),
        onConfirm: async () => {
          await deleteProject(projectId);
        },
      });
    },
    [data.items, data.projects, deleteProject, t],
  );

  const requestDeleteItem = useCallback(
    (itemId: string) => {
      const item = data.items.find((candidate) => candidate.id === itemId);
      if (!item) return;
      const project = data.projects.find((candidate) => candidate.id === item.projectId);

      hostCallbacksRef.current.setConfirmDialog({
        variant: 'danger',
        title: t('generated.contexts.projectplannercontext.delete_item_e3fbac1b'),
        message: t('generated.contexts.projectplannercontext.the_selected_item_will_be_permanently_removed_from_proje_cf6c54ee'),
        contextItems: [
          { label: t('generated.contexts.projectplannercontext.item_177db219'), value: item.title },
          ...(project ? [{ label: t('generated.contexts.projectplannercontext.project_fc877701'), value: project.name }] : []),
        ],
        irreversible: true,
        consequences: t('generated.contexts.projectplannercontext.the_deleted_item_cannot_be_restored_8ab41906'),
        confirmLabel: t('generated.components.project_planner.projectplannerview.delete_item_afc7d611'),
        onConfirm: async () => {
          await deleteItem(itemId);
        },
      });
    },
    [data.items, data.projects, deleteItem, t],
  );

  const materializeProject = useCallback(
    async (projectId: string, parentDirectory: string, folderName: string) => {
      if (!plannerClient.isAvailable()) return false;
      const result = await runMutation(() => plannerClient.materializeProject(projectId, parentDirectory, folderName));
      if (!result) return false;
      setSelectedProjectId(result.project.id);
      try {
        await hostCallbacksRef.current.onRepositoryMaterialized(result.repoPath);
      } catch (activationError: unknown) {
        const message = activationError instanceof Error ? activationError.message : String(activationError);
        // Materialization is already persisted at this point. Treat a
        // follow-up workspace activation failure as a partial success so a
        // retry cannot create a duplicate repository or report the write as
        // failed.
        hostCallbacksRef.current.onToast(
          formatTranslated(tr, 'Repository erstellt, aber nicht aktiviert: {0}', 'Repository was created, but could not be activated: {0}', message),
          true,
        );
      }
      return true;
    },
    [runMutation, tr, setSelectedProjectId],
  );

  const selectedProject = useMemo(() => data.projects.find((project) => project.id === selectedProjectId) || null, [data.projects, selectedProjectId]);

  const selectProject = useCallback(
    (projectId: string) => {
      setSelectedProjectId(projectId);
      const project = data.projects.find((candidate) => candidate.id === projectId);
      if (project?.repoPath && (!activeRepo || repoKey(project.repoPath) !== repoKey(activeRepo))) {
        void hostCallbacksRef.current.onRepositorySelected(project.repoPath);
      }
    },
    [activeRepo, data.projects, setSelectedProjectId],
  );

  const requestProjectAction = useCallback(
    (projectId: string, action: PlannerProjectActionRequest['action']) => {
      if (!data.projects.some((project) => project.id === projectId)) return;
      setSelectedProjectId(projectId);
      setProjectActionRequest({ requestId: ++projectActionRequestIdRef.current, projectId, action });
    },
    [data.projects, setSelectedProjectId],
  );

  const requestCreateProject = useCallback(() => {
    setCreateProjectRequestId((current) => current + 1);
  }, []);

  const requestCreateItem = useCallback((projectId: string) => requestProjectAction(projectId, 'create-item'), [requestProjectAction]);

  const requestEditProject = useCallback((projectId: string) => requestProjectAction(projectId, 'edit-project'), [requestProjectAction]);

  const activateRepositoryProject = useCallback(
    async (repoPath: string) => {
      try {
        if (!activeRepo || repoKey(activeRepo) !== repoKey(repoPath)) {
          await hostCallbacksRef.current.onRepositorySelected(repoPath);
        }
        return true;
      } catch (activationError) {
        const message = activationError instanceof Error ? activationError.message : String(activationError);
        hostCallbacksRef.current.onToast(message, true);
        return false;
      }
    },
    [activeRepo],
  );

  const notify = useCallback((message: string, isError: boolean) => {
    hostCallbacksRef.current.onToast(message, isError);
  }, []);

  const itemsForSelectedProject = useMemo(
    () => (selectedProjectId ? data.items.filter((item) => item.projectId === selectedProjectId) : []),
    [data.items, selectedProjectId],
  );

  const value = useMemo<ProjectPlannerContextValue>(
    () => ({
      data,
      selectedProject,
      selectedProjectId,
      itemsForSelectedProject,
      createProjectRequestId,
      projectActionRequest,
      loading,
      busy,
      error,
      requestCreateProject,
      requestCreateItem,
      requestEditProject,
      requestDeleteProject,
      requestDeleteItem,
      selectProject,
      createProject,
      createRepositoryProject,
      updateProject,
      deleteProject,
      createItem,
      updateItem,
      deleteItem,
      materializeProject,
      activateRepositoryProject,
      notify,
      refresh,
    }),
    [
      busy,
      createItem,
      createProject,
      createRepositoryProject,
      createProjectRequestId,
      data,
      activateRepositoryProject,
      deleteItem,
      deleteProject,
      error,
      itemsForSelectedProject,
      loading,
      materializeProject,
      notify,
      projectActionRequest,
      refresh,
      requestCreateProject,
      requestCreateItem,
      requestDeleteItem,
      requestDeleteProject,
      requestEditProject,
      selectedProject,
      selectedProjectId,
      selectProject,
      updateItem,
      updateProject,
    ],
  );

  return <ProjectPlannerContext.Provider value={value}>{children}</ProjectPlannerContext.Provider>;
};

export const useProjectPlanner = (): ProjectPlannerContextValue => {
  const value = useContext(ProjectPlannerContext);
  if (!value) throw new Error('useProjectPlanner must be used within ProjectPlannerProvider');
  return value;
};
