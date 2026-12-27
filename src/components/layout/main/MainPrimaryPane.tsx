import { RepositorySecretScanAllowlistView } from '@/components/repository-security/RepositorySecretScanAllowlistView';
import { viewModules } from '@/data/viewModules';
import { AnalyticsSkeleton } from '@/components/repository-analytics/AnalyticsSkeleton';
/* eslint-disable complexity -- this component is the intentionally central primary-pane route switch. */
import React from 'react';
import { FolderGit2 } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { RecoveryCenter } from '@/components/RecoveryCenter';
import { BranchHeadNotice } from '@/components/recovery-center/BranchHeadNotice';
import { StagingArea } from '@/components/staging-area';
import { useRepositoryContext, useRepositoryRunStore, useSettingsContext, useUIContext, useWorkflowContext } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type { DiffRequest } from '@/types/diff';
import type { EditorPosition } from '@/types/editor';
import type { WorkingDirectoryNavigationGuard } from '@/components/layout/hooks/useMainViewInspector';
import type { WorkingTreeState } from '@/hooks/useWorkingTreeSnapshot';
import { PRIMARY_PANE_MIN_WIDTH } from '@/components/layout/hooks/useMainViewPaneResizer';
import { getMainPrimaryRoute, getMainPrimaryTitle, hasMainPrimaryHeader } from './mainPrimaryRoute';
import { fileViewerRequestFromDiff, fileViewerRequestFromWorkingFile } from '@/components/file-viewer/fileViewerRequest';
import { RepositoryRunConsole } from '@/components/repository-run/RepositoryRunConsole';
import { LocalRepositoriesView } from '@/components/local-repositories/LocalRepositoriesView';
import { RepositoryRunConfigView } from '@/components/repository-run/RepositoryRunConfigView';
import { RemoteConfigurationView } from '@/components/hosting/RemoteConfigurationView';
import { RepositoryPublicationView } from '@/components/repository-publication/RepositoryPublicationView';
import { useCommitMessageEditor } from '@/components/commit-graph/useCommitMessageEditor';

const CommitGraph = viewModules.repo.View;
const FileViewer = viewModules.file.View;
const ProjectPlannerView = viewModules.planner.View;
const HostingWorkspaceView = viewModules.hosting.View;
const SettingsMainContent = viewModules.settings.View;
const RepositoryReleaseCreator = viewModules.release.View;
const RepositoryAnalyticsView = viewModules.analytics.View;

type MainPrimaryPaneProps = {
  primaryPaneBasis: string;
  showInspectorPane: boolean;
  workingTree: WorkingTreeState;
  activeDiffRequest: DiffRequest | null;
  workingDirectoryFilePath: string | null;
  workingDirectoryFilePosition?: EditorPosition;
  onOpenWorkingDirectoryFile: (path: string, position?: EditorPosition) => void;
  activeConflictPath: string | null;
  showRecoveryCenter: boolean;
  closeConflictResolver: () => void;
  closeRecoveryCenter: () => void;
  onCloseFileViewer: () => void;
  handleOpenDiff: (request: DiffRequest) => void;
  handleToggleRecoveryCenter: () => void;
  handleSelectCommitDirect: (hash: string | null) => void;
  onWorkingDirectoryNavigationGuardChange: (guard: WorkingDirectoryNavigationGuard | null) => void;
};

export const MainPrimaryPane: React.FC<MainPrimaryPaneProps> = ({
  primaryPaneBasis,
  showInspectorPane,
  workingTree,
  activeDiffRequest,
  workingDirectoryFilePath,
  workingDirectoryFilePosition,
  onOpenWorkingDirectoryFile,
  activeConflictPath,
  showRecoveryCenter,
  closeConflictResolver,
  closeRecoveryCenter,
  onCloseFileViewer,
  handleOpenDiff,
  handleToggleRecoveryCenter,
  handleSelectCommitDirect,
  onWorkingDirectoryNavigationGuardChange,
}) => {
  const ui = useUIContext();
  const settingsState = useSettingsContext();
  const repository = useRepositoryContext();
  const workflow = useWorkflowContext();
  const showRunConsole = useRepositoryRunStore((state) => state.isRunConsoleOpen && state.runState !== null);
  const commitEditor = useCommitMessageEditor(repository.activeRepo, repository.selectedCommit, repository.onNavigateToCommit, repository.triggerRefresh);
  const { t } = useI18n();
  const [workingDirectoryCloseRequest, setWorkingDirectoryCloseRequest] = React.useState<(() => void) | null>(null);
  const handleWorkingDirectoryCloseRequestChange = React.useCallback((request: (() => void) | null) => {
    setWorkingDirectoryCloseRequest(() => request);
  }, []);
  const fileViewerRequest = React.useMemo(
    () =>
      repository.activeRepo &&
      (activeDiffRequest
        ? fileViewerRequestFromDiff(repository.activeRepo, activeDiffRequest)
        : workingDirectoryFilePath
          ? fileViewerRequestFromWorkingFile(repository.activeRepo, workingDirectoryFilePath, workingDirectoryFilePosition)
          : null),
    [repository.activeRepo, activeDiffRequest, workingDirectoryFilePath, workingDirectoryFilePosition],
  );
  const closeFileViewer = () => {
    if (workingDirectoryCloseRequest) workingDirectoryCloseRequest();
    else onCloseFileViewer();
  };

  const route = getMainPrimaryRoute({
    activeConflictPath,
    activeDiffRequest,
    workingDirectoryFilePath,
    activeTab: ui.activeTab,
    showRecoveryCenter,
    showRunConsole,
    showRunConfig: ui.isRunConfigOpen,
    showSecretScanAllowlist: ui.isSecretScanAllowlistOpen,
    showRemoteConfig: ui.isRemoteConfigOpen,
    showReleaseCreator: ui.isReleaseCreatorOpen,
    showRepositoryPublication: ui.isRepositoryPublicationOpen,
  });
  const isSettingsView = route === 'settings';
  const isPlannerView = route === 'planner';
  const isHostingView = route === 'hosting';
  const isLocalReposView = route === 'localRepos';
  const isRunConsoleView = route === 'runConsole';
  const isRunConfigView = route === 'runConfig';
  const isSecretScanAllowlistView = route === 'secretScanAllowlist';
  const isRemoteConfigView = route === 'remoteConfig';
  const isAnalyticsView = route === 'analytics';
  const isReleaseCreatorView = route === 'releaseCreator';
  const isRepositoryPublicationView = route === 'repositoryPublication';
  const primaryPaneTitle = getMainPrimaryTitle(route, t);
  const shouldShowPrimaryPaneHeader = hasMainPrimaryHeader(route);
  const lazyPaneFallback = (
    <div
      style={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--text-secondary)',
        fontSize: '0.85rem',
        padding: '16px',
      }}
    >
      {t('generated.components.layout.sidebar.settingssidebarcontent.loading_7f8a8587')}
    </div>
  );

  return (
    <div
      className="pane"
      data-tutorial="primary"
      data-tutorial-route={route}
      style={
        isSettingsView ||
        isPlannerView ||
        isHostingView ||
        isLocalReposView ||
        isRunConfigView ||
        isRemoteConfigView ||
        isAnalyticsView ||
        isSecretScanAllowlistView ||
        isReleaseCreatorView ||
        isRepositoryPublicationView ||
        !showInspectorPane
          ? { minWidth: 0 }
          : { flex: `0 1 ${primaryPaneBasis}`, minWidth: `${PRIMARY_PANE_MIN_WIDTH}px` }
      }
    >
      {commitEditor.dialog}
      {shouldShowPrimaryPaneHeader && (
        <div className={`pane-header pane-header-main${activeConflictPath ? ' pane-header-main--conflict' : ''}`}>
          <span className="pane-header-main-title">{primaryPaneTitle}</span>
          {isSettingsView ? null : isRepositoryPublicationView ? (
            <button className="icon-btn pane-header-nav-btn" onClick={ui.onCloseRepositoryPublication}>
              {t('ui.mainPrimaryPane.back')}
            </button>
          ) : isReleaseCreatorView ? (
            <button className="icon-btn pane-header-nav-btn" onClick={ui.onCloseReleaseCreator}>
              {t('ui.mainPrimaryPane.back')}
            </button>
          ) : isSecretScanAllowlistView ? (
            <button className="icon-btn pane-header-nav-btn" onClick={ui.onCloseSecretScanAllowlist}>
              {t('ui.mainPrimaryPane.backToRepository')}
            </button>
          ) : isRunConfigView || isRemoteConfigView ? (
            <button className="icon-btn pane-header-nav-btn" onClick={isRemoteConfigView ? ui.onCloseRemoteConfig : ui.onCloseRunConfig}>
              {t('ui.mainPrimaryPane.backToRepository')}
            </button>
          ) : showRecoveryCenter ? (
            <button data-tutorial="close-recovery" className="icon-btn pane-header-nav-btn" onClick={closeRecoveryCenter}>
              {t('generated.components.layout.main.mainprimarypane.back_to_graph_07687079')}
            </button>
          ) : fileViewerRequest ? (
            <button className="icon-btn pane-header-nav-btn" onClick={closeFileViewer}>
              {t('generated.components.layout.main.mainprimarypane.back_to_graph_07687079')}
            </button>
          ) : activeConflictPath ? (
            <button data-tutorial="conflict-close" className="icon-btn pane-header-nav-btn" onClick={closeConflictResolver}>
              {t('generated.components.layout.main.mainprimarypane.back_to_graph_07687079')}
            </button>
          ) : null}
        </div>
      )}

      <div
        data-tutorial={route === 'graph' || route === 'recovery' ? 'graph' : undefined}
        className="pane-content"
        style={{ padding: 0, ...(isAnalyticsView ? { overflow: 'hidden' } : {}) }}
      >
        {isAnalyticsView ? (
          <React.Suspense fallback={<AnalyticsSkeleton />}>
            <RepositoryAnalyticsView
              key={repository.activeRepo ?? ''}
              repoPath={repository.activeRepo}
              restoring={repository.isRestoringRepos}
              refreshTrigger={repository.refreshTrigger}
              busy={workflow.isGitActionRunning}
              onOpenFile={(path, hash) => handleOpenDiff({ path, source: 'commit', commitHash: hash })}
            />
          </React.Suspense>
        ) : isRepositoryPublicationView ? (
          <RepositoryPublicationView key={repository.activeRepo ?? ''} repoPath={repository.activeRepo} requestedConnectionId={ui.publicationConnectionId} />
        ) : isSecretScanAllowlistView ? (
          <RepositorySecretScanAllowlistView key={repository.activeRepo ?? ''} />
        ) : isReleaseCreatorView ? (
          <RepositoryReleaseCreator repoPath={repository.activeRepo} requestedTarget={ui.releaseCreatorTarget} />
        ) : isRemoteConfigView ? (
          <RemoteConfigurationView key={repository.activeRepo ?? ''} repoPath={repository.activeRepo} />
        ) : isRunConfigView ? (
          <RepositoryRunConfigView key={repository.activeRepo ?? ''} />
        ) : isLocalReposView ? (
          <LocalRepositoriesView />
        ) : isPlannerView ? (
          <React.Suspense fallback={lazyPaneFallback}>
            <ProjectPlannerView />
          </React.Suspense>
        ) : isHostingView ? (
          <React.Suspense fallback={lazyPaneFallback}>
            <HostingWorkspaceView />
          </React.Suspense>
        ) : isSettingsView ? (
          <React.Suspense fallback={lazyPaneFallback}>
            <SettingsMainContent
              settings={settingsState.settings}
              onUpdateSettings={settingsState.onUpdateSettings}
              jobs={workflow.jobs}
              onClearJobs={workflow.onClearJobs}
              activeTab={settingsState.settingsTab}
              onSelectTab={settingsState.onSelectSettingsTab}
              onResetLayout={ui.onResetLayout}
            />
          </React.Suspense>
        ) : isRunConsoleView ? (
          <RepositoryRunConsole onOpenFile={({ path, line, column }) => onOpenWorkingDirectoryFile(path, { line: line ?? 1, column })} />
        ) : activeConflictPath ? (
          <StagingArea
            repoPath={repository.activeRepo}
            headProblemNotice={workingTree.headProblem ? <BranchHeadNotice problem={workingTree.headProblem} onOpen={handleToggleRecoveryCenter} /> : undefined}
            onRepoChanged={repository.triggerRefresh}
            onCommitsCreated={repository.triggerCommitRefresh}
            onOpenDiff={handleOpenDiff}
            onCloseConflictResolver={closeConflictResolver}
            viewMode="conflictOnly"
            initialConflictPath={activeConflictPath}
            settings={settingsState.settings}
            workingTreeRepoPath={workingTree.dataRepoPath}
            workingTreeSnapshot={workingTree.snapshot}
            workingTreeStatusRaw={workingTree.statusRaw}
            workingTreeStatus={workingTree.status}
            workingTreeStats={workingTree.stats}
            onRefreshWorkingTree={workingTree.refresh}
          />
        ) : fileViewerRequest || !showRecoveryCenter ? (
          <React.Suspense fallback={lazyPaneFallback}>
            <div
              aria-hidden={fileViewerRequest ? true : undefined}
              style={{
                display: fileViewerRequest ? 'none' : 'block',
                height: '100%',
                overflow: 'auto',
                overflowAnchor: 'none',
              }}
            >
              {!repository.activeRepo && repository.isRestoringRepos ? (
                lazyPaneFallback
              ) : !repository.activeRepo ? (
                <EmptyState
                  fill
                  icon={<FolderGit2 size={32} aria-hidden="true" />}
                  title={t('generated.components.commit_graph.commitgraph.please_select_a_repository_to_view_the_graph_3653ac88')}
                  action={{ label: t('ui.mainPrimaryPane.openLocalRepository'), onClick: () => ui.setActiveTab('localRepos') }}
                />
              ) : workingTree.headProblem ? (
                <BranchHeadNotice problem={workingTree.headProblem} onOpen={handleToggleRecoveryCenter} />
              ) : (
                <CommitGraph
                  repoPath={repository.activeRepo}
                  selectedHash={repository.selectedCommit}
                  navigationRequest={repository.commitNavigationRequest}
                  onNavigationRequestHandled={repository.onCommitNavigationRequestHandled}
                  onSelectCommit={handleSelectCommitDirect}
                  onEditCommitMessage={commitEditor.open}
                  refreshTrigger={repository.refreshTrigger}
                  commitRefreshTrigger={repository.commitRefreshTrigger}
                  showSecondaryHistory={repository.showSecondaryHistory}
                  onOpenDiff={handleOpenDiff}
                  showRecoveryCenter={showRecoveryCenter}
                  onToggleRecoveryCenter={handleToggleRecoveryCenter}
                  currentBranch={repository.currentBranch}
                  branches={repository.branches}
                  conflictingTags={repository.tagConflicts}
                  onMergeBranch={repository.onMergeBranch}
                  onRunGitCommand={workflow.runGitCommand}
                  onOpenConflictResolverForPath={workflow.onOpenConflictResolverForPath}
                  workingTreeStatus={workingTree.status}
                  onRefreshWorkingTree={workingTree.refresh}
                />
              )}
            </div>
            {fileViewerRequest && (
              <FileViewer
                request={fileViewerRequest}
                onClose={onCloseFileViewer}
                onRepoChanged={repository.triggerRefresh}
                refreshTrigger={repository.refreshTrigger}
                onRequestChange={({ path, source, commitHash }) => handleOpenDiff({ path, source, commitHash })}
                onCloseRequestChange={handleWorkingDirectoryCloseRequestChange}
                onNavigationGuardChange={onWorkingDirectoryNavigationGuardChange}
                onNavigateToCommit={repository.onNavigateToCommit}
              />
            )}
          </React.Suspense>
        ) : showRecoveryCenter ? (
          <RecoveryCenter
            repoPath={repository.activeRepo}
            headProblem={workingTree.headProblem}
            refreshTrigger={repository.refreshTrigger}
            onRepoChanged={repository.triggerRefresh}
            settings={settingsState.settings}
          />
        ) : null}
      </div>
    </div>
  );
};
