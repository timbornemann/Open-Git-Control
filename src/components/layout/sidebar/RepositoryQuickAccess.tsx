import type { ReactNode } from 'react';
import { ArrowLeft, BarChart3, Brush, ListTodo, Rocket, Settings2, ShieldCheck, Terminal } from 'lucide-react';
import { RepoCard, RepoCardHeader } from '@/components/sidebar/RepoCard';
import { RepoSidebarLink } from '@/components/sidebar/RepoSidebarLink';
import { useRepositoryRunStore, useUIContext } from '@/contexts/AppStateContext';
import { useProjectPlanner } from '@/contexts/ProjectPlannerContext';
import { useI18n } from '@/i18n';

type Props = { onOpenWorkspace: () => void; onCleanup: () => void };

export function RepositoryQuickAccess({ onOpenWorkspace, onCleanup }: Props) {
  const { t } = useI18n();
  const ui = useUIContext();
  const { selectActiveRepositoryProject } = useProjectPlanner();
  const runStatus = useRepositoryRunStore((state) => state.runState?.status);
  const consoleOpen = useRepositoryRunStore((state) => state.isRunConsoleOpen);
  const openConsole = useRepositoryRunStore((state) => state.openRunConsole);
  const subpage = ui.isRunConfigOpen || ui.isSecretScanAllowlistOpen || ui.isRemoteConfigOpen || ui.isReleaseCreatorOpen || ui.isRepositoryPublicationOpen;
  const title = t('ui.repoSidebarContainer.quickAccess');
  const link = (label: string, icon: ReactNode, open: () => void, current = false) => (
    <RepoSidebarLink label={label} icon={icon} onOpen={open} current={current} />
  );
  return (
    <RepoCard className="repo-quick-access">
      <RepoCardHeader title={title} collapsed={ui.isRepoPanelCollapsed} onToggleCollapsed={ui.onToggleRepoPanelCollapsed} />
      {!ui.isRepoPanelCollapsed && (
        <nav className="repo-sidebar-links" aria-label={title}>
          {ui.onOpenRepositoryAnalytics && link(t('ui.mainPrimaryRoute.statisticsAnalytics'), <BarChart3 size={14} />, ui.onOpenRepositoryAnalytics)}
          {link(t('sidebar.planner'), <ListTodo size={14} />, () => ui.setActiveTab('planner', selectActiveRepositoryProject))}
          {link(t('ui.mainPrimaryRoute.runConfiguration'), <Settings2 size={14} />, ui.onOpenRunConfig, ui.isRunConfigOpen)}
          {link(t('ui.mainPrimaryRoute.secretScanAllowlist'), <ShieldCheck size={14} />, ui.onOpenSecretScanAllowlist, ui.isSecretScanAllowlistOpen)}
          {link(t('ui.mainPrimaryRoute.createRelease'), <Rocket size={14} />, ui.onOpenReleaseCreator, ui.isReleaseCreatorOpen)}
          {link(t('ui.branchPanel.cleanUpBranches'), <Brush size={14} />, onCleanup)}
          {runStatus &&
            link(
              runStatus === 'running' ? t('ui.repositoryRunMenu.openConsole') : t('ui.repositoryRunMenu.openLatestRun'),
              <Terminal size={14} />,
              openConsole,
              consoleOpen && !subpage,
            )}
          {(subpage || (runStatus && consoleOpen)) && link(t('ui.mainPrimaryPane.backToRepository'), <ArrowLeft size={14} />, onOpenWorkspace)}
        </nav>
      )}
    </RepoCard>
  );
}
