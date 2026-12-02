import React from 'react';
import { BarChart3, Settings, FolderOpen, FolderGit2, Globe, ListTodo, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { AppSidebarProps } from './AppSidebar.types';
import { useSourceText } from '@/hooks/useSourceText';
import { useI18n } from '@/i18n';
import { UpdateNotification } from './UpdateNotification';
import { UserNotesNotification } from '@/components/user-notes/UserNotesNotification';
import { RepositoryActivityRail } from './RepositoryActivityRail';
import { SystemToolsWarning } from '@/components/system-tools/SystemToolsWarning';
import { preloadViewModule } from '@/data/viewModules';

const tabPreloadHandlers = (tab: AppSidebarProps['activeTab']) => ({
  onPointerEnter: () => void preloadViewModule(tab),
  onFocus: () => void preloadViewModule(tab),
});

type SidebarActivityBarProps = Pick<AppSidebarProps, 'activeTab' | 'setActiveTab'> & {
  isSidebarCollapsed: boolean;
  onToggleSidebar: () => void;
};

export const SidebarActivityBar: React.FC<SidebarActivityBarProps> = ({ activeTab, setActiveTab, isSidebarCollapsed, onToggleSidebar }) => {
  const uiText = useSourceText();
  const { t, tr } = useI18n();
  const activateTab = (tab: AppSidebarProps['activeTab']) => {
    if (tab === activeTab) {
      onToggleSidebar();
      return;
    }
    setActiveTab(tab);
    if (isSidebarCollapsed) onToggleSidebar();
  };
  return (
    <div className="activity-bar">
      <button
        className="icon-btn activity-bar-panel-toggle"
        data-tutorial="sidebar-toggle"
        aria-expanded={!isSidebarCollapsed}
        onClick={onToggleSidebar}
        title={isSidebarCollapsed ? t('sidebar.open') : t('sidebar.close')}
        aria-label={isSidebarCollapsed ? t('sidebar.open') : t('sidebar.close')}
      >
        {isSidebarCollapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
      </button>
      <button
        {...tabPreloadHandlers('repo')}
        data-tutorial="nav-repo"
        className={`icon-btn ${activeTab === 'repo' ? 'active' : ''}`}
        onClick={() => activateTab('repo')}
        title={t('sidebar.currentRepository')}
      >
        <FolderGit2 size={22} />
      </button>
      <button
        {...tabPreloadHandlers('analytics')}
        data-tutorial="nav-analytics"
        className={`icon-btn ${activeTab === 'analytics' ? 'active' : ''}`}
        onClick={() => activateTab('analytics')}
        title={tr('Statistik & Analyse', 'Statistics & analytics')}
        aria-label={tr('Statistik & Analyse', 'Statistics & analytics')}
        aria-current={activeTab === 'analytics' ? 'page' : undefined}
      >
        <BarChart3 size={22} />
      </button>
      <button
        {...tabPreloadHandlers('planner')}
        data-tutorial="nav-planner"
        className={`icon-btn ${activeTab === 'planner' ? 'active' : ''}`}
        onClick={() => activateTab('planner')}
        title={t('sidebar.planner')}
      >
        <ListTodo size={22} />
      </button>
      <button
        data-tutorial="nav-localRepos"
        className={`icon-btn ${activeTab === 'localRepos' ? 'active' : ''}`}
        onClick={() => activateTab('localRepos')}
        title={t('sidebar.localRepos')}
      >
        <FolderOpen size={22} />
      </button>
      <button
        {...tabPreloadHandlers('hosting')}
        data-tutorial="nav-hosting"
        className={`icon-btn ${activeTab === 'hosting' || activeTab === 'github' ? 'active' : ''}`}
        onClick={() => activateTab('hosting')}
        title={uiText('Hosting')}
      >
        <Globe size={22} />
      </button>
      <div className="repository-activity-slot">
        <RepositoryActivityRail />
      </div>
      <UpdateNotification />
      <UserNotesNotification />
      <SystemToolsWarning />
      <button
        {...tabPreloadHandlers('settings')}
        data-tutorial="nav-settings"
        className={`icon-btn ${activeTab === 'settings' ? 'active' : ''}`}
        onClick={() => activateTab('settings')}
        title={t('sidebar.settings')}
      >
        <Settings size={22} />
      </button>
    </div>
  );
};
