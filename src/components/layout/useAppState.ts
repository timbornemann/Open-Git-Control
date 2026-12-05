import { useRepositorySecretScanAllowlist } from '@/app/state/useRepositorySecretScanAllowlist';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useToastQueue } from '@/hooks/useToastQueue';
import { useDialogControllers } from './hooks/useDialogControllers';
import { useWorkspaceDomain } from './hooks/useWorkspaceDomain';
import { useRepositoryDomain } from './hooks/useRepositoryDomain';
import { useSidebarCollapseState } from './state/useSidebarCollapseState';
import { useBranchTrackingWorkflow } from './workflows/useBranchTrackingWorkflow';
import { useConflictResolverWorkflow } from './workflows/useConflictResolverWorkflow';
import { useGitCommandWorkflow } from './workflows/useGitCommandWorkflow';
import { useRepoUnavailableWorkflow } from './workflows/useRepoUnavailableWorkflow';
import { useRepositoryCreationWorkflow } from './workflows/useRepositoryCreationWorkflow';
import { useRepositoryCloneWorkflow } from './hooks/useRepositoryCloneWorkflow';
import { useGitJobEvents } from '@/app/state/useGitJobEvents';
import { useRepoScopedNavigationState } from '@/app/state/useRepoScopedNavigationState';
import { useSettingsState } from '@/app/state/useSettingsState';
import { useRepositoryRun } from '@/app/state/useRepositoryRun';
import type { HostedRepositoryRef } from '@/types/hostingDtos';
import type { AppTabId } from '@/app/state/contracts';
import { requestWorkingDirectoryNavigation, type WorkingDirectoryNavigationTarget } from '@/components/working-directory/workingDirectoryNavigationGuard';
import { prepareGitErrorNotification, type GitErrorEnvironment } from './workflows/gitErrorPresentation';
import type { NotificationMessage } from '@/types/notifications';
import { useHostingState } from '@/components/hosting/hostingState';
import { hideRemoteTransferResult } from '@/components/hosting/remoteTransferState';

type RepositorySubview =
  | { kind: 'runConfig' | 'remoteConfig' | 'secretScanAllowlist' }
  | { kind: 'releaseCreator'; target?: HostedRepositoryRef }
  | { kind: 'publication'; connectionId?: string; returnTab: 'repo' | 'hosting' };

export const useAppState = () => {
  const [plannerRefreshSignal, setPlannerRefreshSignal] = useState(0);
  const [subview, setSubview] = useState<RepositorySubview | null>(null);
  const errorEnvironment = useRef<GitErrorEnvironment | null>(null);
  const prepareNotification = useCallback((message: NotificationMessage) => prepareGitErrorNotification(message, () => errorEnvironment.current), []);

  const {
    toast: gitActionToast,
    toasts: gitActionToasts,
    setToast: setGitActionToast,
    dismiss: dismissToast,
    notifications,
  } = useToastQueue({
    autoHideMs: 3000,
    errorAutoHideMs: null,
    prepareMessage: prepareNotification,
  });

  const {
    confirmDialog,
    setConfirmDialog,
    inputDialog,
    setInputDialog,
    closeConfirmDialog,
    executeConfirmDialog,
    executeConfirmDialogSecondary,
    closeInputDialog,
    executeInputDialog,
  } = useDialogControllers();

  const { settings, settingsReady, handleUpdateSettings, updateSettingsWithResult, t } = useSettingsState({ setGitActionToast });

  const {
    selectedCommit,
    setSelectedCommit,
    commitNavigationRequest,
    consumeCommitNavigationRequest,
    autoOpenConflictResolverPath,
    setAutoOpenConflictResolverPath,
    clearAutoOpenConflictResolverPath,
    refreshTrigger,
    triggerRefresh,
    commitRefreshTrigger,
    triggerCommitRefresh,
    resetRepoScopedUi,
    navigateToCommit: navigateToCommitRequest,
  } = useRepoScopedNavigationState({
    setConfirmDialog,
    setInputDialog,
  });

  const resetRepositoryView = useCallback(() => {
    resetRepoScopedUi();
    setSubview(null);
  }, [resetRepoScopedUi]);

  const { jobs, clearJobs } = useGitJobEvents();

  const workspace = useWorkspaceDomain({
    triggerRefresh,
    setConfirmDialog,
    setInputDialog,
    setGitActionToast,
    onRepoActivated: resetRepositoryView,
    onNoActiveRepo: resetRepositoryView,
    language: settings.language,
  });
  const { commitActiveTab } = workspace;
  // Commit the tab, its exclusive subview and any destination-specific work only after the editor releases navigation.
  const navigate = useCallback(
    (destination: AppTabId | RepositorySubview, target: string | WorkingDirectoryNavigationTarget, afterNavigation?: () => void) => {
      requestWorkingDirectoryNavigation(typeof target === 'string' ? { kind: 'view', label: target } : target, () => {
        setSubview(typeof destination === 'string' ? null : destination);
        commitActiveTab(typeof destination === 'string' ? destination : 'repo');
        afterNavigation?.();
      });
    },
    [commitActiveTab],
  );
  const onShowConsole = useCallback((show: () => void) => navigate('repo', t('ui.useRepositoryRun.runConsole'), show), [navigate, t]);
  const repositoryRun = useRepositoryRun({ activeRepo: workspace.activeRepo, triggerRefresh, notify: notifications.publish, t, onShowConsole });
  const { closeRunConsole, isRunConsoleOpen } = repositoryRun;
  const currentView = useRef({ tab: workspace.activeTab, subview, isRunConsoleOpen });
  useLayoutEffect(() => {
    currentView.current = { tab: workspace.activeTab, subview, isRunConsoleOpen };
  }, [workspace.activeTab, subview, isRunConsoleOpen]);
  const onOpenRepoWorkspace = useCallback(
    (afterNavigation?: () => void, target?: WorkingDirectoryNavigationTarget) => {
      const current = currentView.current;
      if (current.tab === 'repo' && !current.subview && !current.isRunConsoleOpen && !afterNavigation) return;
      navigate('repo', target ?? t('ui.useAppState.repositoryWorkspace'), () => {
        closeRunConsole();
        afterNavigation?.();
      });
    },
    [navigate, closeRunConsole, t],
  );
  const setActiveTab = useCallback(
    (tab: AppTabId, afterNavigation?: () => void) => {
      if (tab === 'repo') return onOpenRepoWorkspace(afterNavigation);
      if (tab === currentView.current.tab && !afterNavigation) return;
      navigate(tab, tab === 'analytics' ? t('ui.useAppState.repositoryAnalytics') : tab, () => {
        if (tab === 'analytics') closeRunConsole();
        afterNavigation?.();
      });
    },
    [onOpenRepoWorkspace, navigate, closeRunConsole, t],
  );
  const openRemoteConfig = useCallback(
    (afterNavigation?: () => void) => navigate({ kind: 'remoteConfig' }, t('ui.useAppState.remoteConfiguration'), afterNavigation),
    [navigate, t],
  );
  const onOpenSecretScanAllowlist = useCallback(
    (afterNavigation?: () => void) => {
      navigate({ kind: 'secretScanAllowlist' }, t('ui.useAppState.secretScanAllowlist'), afterNavigation);
    },
    [navigate, t],
  );
  useRepositorySecretScanAllowlist(workspace.activeRepo, settings.language, setGitActionToast, onOpenSecretScanAllowlist);
  const { activeGitActionLabel, activeGitCommand, isGitActionRunning, isGitActionRunningRef, runGitCommand, setActiveGitActionLabel } = useGitCommandWorkflow({
    workspace: {
      activeRepo: workspace.activeRepo,
      addOpenRepo: workspace.addOpenRepo,
      setActiveTab,
    },
    settings,
    onUpdateSettings: handleUpdateSettings,
    triggerRefresh,
    setConfirmDialog,
    setGitActionToast,
    setConflictResolverPath: setAutoOpenConflictResolverPath,
  });

  const {
    activeSidebarCollapseState,
    sidebarGeneralCollapseState,
    toggleBranchPanelCollapsed,
    toggleTagPanelCollapsed,
    toggleRemotePanelCollapsed,
    toggleSubmodulePanelCollapsed,
    toggleRepoPanelCollapsed,
  } = useSidebarCollapseState({
    activeRepo: workspace.activeRepo,
  });

  useRepoUnavailableWorkflow({
    activeRepo: workspace.activeRepo,
    handleCloseRepo: workspace.handleCloseRepo,
    handleRecoverRepo: workspace.handleRecoverRepo,
    setPlannerRefreshSignal,
    setConfirmDialog,
    setGitActionToast,
    language: settings.language,
  });

  const { openConflictResolverForPath } = useConflictResolverWorkflow({
    setActiveTab,
    setConflictResolverPath: setAutoOpenConflictResolverPath,
    setGitActionToast,
    triggerRefresh,
    language: settings.language,
  });

  const navigateToCommit = useCallback((hash: string) => navigateToCommitRequest(hash, setActiveTab), [navigateToCommitRequest, setActiveTab]);

  const repository = useRepositoryDomain({
    activeRepo: workspace.activeRepo,
    refreshTrigger,
    triggerRefresh,
    setGitActionToast,
    setActiveGitActionLabel,
    isGitActionRunningRef,
    runGitCommand,
    setConfirmDialog,
    setInputDialog,
    autoFetchIntervalMs: settings.autoFetchIntervalMs,
    language: settings.language,
    onNavigateToCommit: navigateToCommit,
  });

  useLayoutEffect(() => {
    errorEnvironment.current = {
      repoPath: workspace.activeRepo,
      t,
      notify: notifications.publish,
      openWorkspace: () =>
        onOpenRepoWorkspace(() => {
          hideRemoteTransferResult();
          resetRepoScopedUi();
        }),
      openRepositories: () => navigate('localRepos', t('ui.useAppState.repositoryList'), hideRemoteTransferResult),
      openAccounts: (connectionId) =>
        navigate('hosting', t('ui.useAppState.hostingAccounts'), () => {
          hideRemoteTransferResult();
          useHostingState.getState().navigate('connections');
          if (connectionId) useHostingState.getState().requestConnectionEditor(connectionId);
        }),
      openRemoteConfiguration: () =>
        openRemoteConfig(() => {
          hideRemoteTransferResult();
          resetRepoScopedUi();
        }),
      openConflict: (path) => openConflictResolverForPath(path, hideRemoteTransferResult),
    };
  }, [workspace.activeRepo, t, notifications, navigate, onOpenRepoWorkspace, resetRepoScopedUi, openRemoteConfig, openConflictResolverForPath]);

  const clone = useRepositoryCloneWorkflow({
    onRepoCloned: workspace.addOpenRepo,
    setActiveTab,
    t,
  });
  const { handleCloneByUrl } = useRepositoryCreationWorkflow({
    cloneRepository: clone.cloneRepository,
    setInputDialog,
    setGitActionToast,
    t,
  });

  const { handleCheckoutRemoteBranch, handleSetUpstreamForCurrentBranch } = useBranchTrackingWorkflow({
    activeRepo: workspace.activeRepo,
    currentBranch: repository.currentBranch,
    runGitCommand,
    setGitActionToast,
    language: settings.language,
  });

  const closeSubview = (kind: RepositorySubview['kind']) => {
    if (subview?.kind !== kind) return;
    const tab = subview.kind === 'publication' ? subview.returnTab : subview.kind === 'releaseCreator' && subview.target ? 'hosting' : 'repo';
    navigate(tab, tab);
  };

  return {
    activeTab: workspace.activeTab,
    setActiveTab,
    onOpenRepoWorkspace,
    isRunConfigOpen: subview?.kind === 'runConfig',
    onOpenRepositoryAnalytics: () => setActiveTab('analytics'),
    onOpenRunConfig: () => navigate({ kind: 'runConfig' }, t('ui.mainPrimaryRoute.runConfiguration')),
    onCloseRunConfig: () => closeSubview('runConfig'),
    isRemoteConfigOpen: subview?.kind === 'remoteConfig',
    onOpenRemoteConfig: openRemoteConfig,
    onCloseRemoteConfig: () => closeSubview('remoteConfig'),
    isSecretScanAllowlistOpen: subview?.kind === 'secretScanAllowlist',
    onCloseSecretScanAllowlist: () => closeSubview('secretScanAllowlist'),
    onOpenSecretScanAllowlist,
    isReleaseCreatorOpen: subview?.kind === 'releaseCreator',
    releaseCreatorTarget: subview?.kind === 'releaseCreator' ? (subview.target ?? null) : null,
    onOpenReleaseCreator: (target?: HostedRepositoryRef) => navigate({ kind: 'releaseCreator', target }, t('ui.useAppState.release')),
    onCloseReleaseCreator: () => closeSubview('releaseCreator'),
    isRepositoryPublicationOpen: subview?.kind === 'publication',
    publicationConnectionId: subview?.kind === 'publication' ? subview.connectionId : undefined,
    onOpenRepositoryPublication: (connectionId?: string) =>
      navigate(
        { kind: 'publication', connectionId, returnTab: workspace.activeTab === 'hosting' || workspace.activeTab === 'github' ? 'hosting' : 'repo' },
        t('ui.useAppState.repositoryPublication'),
        closeRunConsole,
      ),
    onCloseRepositoryPublication: () => closeSubview('publication'),
    openRepos: workspace.openRepos,
    isRestoringRepos: workspace.isRestoringRepos,
    repoMeta: workspace.repoMeta,
    repoSortBy: workspace.repoSortBy,
    setRepoSortBy: workspace.setRepoSortBy,
    activeRepo: workspace.activeRepo,
    addOpenRepo: workspace.addOpenRepo,
    handleOpenFolder: workspace.handleOpenFolder,
    handleSwitchRepo: workspace.handleSwitchRepo,
    handleCloseRepo: workspace.handleCloseRepo,
    handleToggleRepoPin: workspace.toggleRepoPin,
    handleSetRepoPins: workspace.setRepoPins,

    refreshTrigger,
    triggerRefresh,
    commitRefreshTrigger,
    triggerCommitRefresh,
    selectedCommit,
    setSelectedCommit,
    commitNavigationRequest,
    consumeCommitNavigationRequest,
    onNavigateToCommit: navigateToCommit,
    autoOpenConflictResolverPath,
    clearAutoOpenConflictResolverPath,
    openConflictResolverForPath,

    isGitActionRunning,
    activeGitCommand,
    activeGitActionLabel,
    runGitCommand,
    gitActionToast,
    gitActionToasts,
    setGitActionToast,
    dismissToast,
    notifications,

    branches: repository.branches,
    currentBranch: repository.currentBranch,
    isCreatingBranch: repository.isCreatingBranch,
    setIsCreatingBranch: repository.setIsCreatingBranch,
    branchContextMenu: repository.branchContextMenu,
    setBranchContextMenu: repository.setBranchContextMenu,
    isBranchPanelCollapsed: activeSidebarCollapseState.branchPanelCollapsed,
    toggleBranchPanelCollapsed,
    isTagPanelCollapsed: activeSidebarCollapseState.tagPanelCollapsed,
    toggleTagPanelCollapsed,
    isRepoPanelCollapsed: sidebarGeneralCollapseState.repoPanelCollapsed,
    toggleRepoPanelCollapsed,

    tags: repository.tags,
    tagConflicts: repository.tagConflicts,
    remotes: repository.remotes,
    submodules: repository.submodules,
    hasRemoteOrigin: repository.hasRemoteOrigin,
    remoteSync: repository.remoteSync,
    remoteStatus: repository.remoteStatus,
    refreshRemoteState: repository.refreshRemoteState,
    isRemotePanelCollapsed: activeSidebarCollapseState.remotePanelCollapsed,
    toggleRemotePanelCollapsed,
    isSubmodulePanelCollapsed: activeSidebarCollapseState.submodulePanelCollapsed,
    toggleSubmodulePanelCollapsed,

    handleCreateBranch: repository.handleCreateBranch,
    handleDeleteBranch: repository.handleDeleteBranch,
    handleMergeBranch: repository.handleMergeBranch,
    handleRenameBranch: repository.handleRenameBranch,
    handleCreateTag: repository.handleCreateTag,
    handleDeleteTag: repository.handleDeleteTag,
    handleSelectTag: repository.handleSelectTag,
    handlePushTags: repository.handlePushTags,
    handleAddRemote: repository.handleAddRemote,
    handleRemoveRemote: repository.handleRemoveRemote,
    handleRenameRemote: repository.handleRenameRemote,
    handleSetRemoteUrl: repository.handleSetRemoteUrl,
    handleSubmoduleInitUpdate: repository.handleSubmoduleInitUpdate,
    handleSubmoduleSync: repository.handleSubmoduleSync,
    handleOpenSubmodule: repository.handleOpenSubmodule,
    handleSetUpstreamForCurrentBranch,
    handleCheckoutRemoteBranch,

    isCloning: clone.isCloning,
    closeCloneProgress: clone.closeCloneProgress,
    cloneLog: clone.cloneLog,
    cloneRepoName: clone.cloneRepoName,
    cloneFinished: clone.cloneFinished,
    cloneError: clone.cloneError,
    handleCloneByUrl,

    settings,
    handleUpdateSettings,
    settingsReady,
    updateSettingsWithResult,
    plannerRefreshSignal,
    jobs,
    clearJobs,
    repositoryRun,

    confirmDialog,
    setConfirmDialog,
    inputDialog,
    setInputDialog,
    closeConfirmDialog,
    executeConfirmDialog,
    executeConfirmDialogSecondary,
    closeInputDialog,
    executeInputDialog,
  };
};
