import { useState } from 'react';
import { BookOpen, GitPullRequest, LayoutDashboard, RefreshCw, Server, Settings2, Tag, Workflow, UploadCloud } from 'lucide-react';
import type { ReactNode } from 'react';
import { useGitStore, useUIStore } from '@/contexts/AppStateContext';
import { RepoCard, RepoCardContent, RepoCardHeader } from '@/components/sidebar/RepoCard';
import { RepoSidebarLink } from '@/components/sidebar/RepoSidebarLink';
import { IconButton } from '@/components/ui/IconButton';
import { useI18n } from '@/i18n';
import { useHostingState, type HostingSection } from './hostingState';
import { useRepositoryHosting } from './useRepositoryHosting';
import { HostingSidebarTarget } from './HostingSidebarTarget';
import { hostingRepositoryLabels } from './hostingLabels';
import './hosting.css';
import './hosting-sidebar.css';
import { useHostingConnections } from './useHostingConnections';

export function HostingSidebar({ local = false }: { local?: boolean }) {
  useHostingConnections();
  const { t } = useI18n();
  const state = useHostingState();
  const activeRepo = useGitStore((s) => s.activeRepo);
  const onToast = useGitStore((s) => s.onToast);
  const activeTab = useUIStore((s) => s.activeTab);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const onOpenRemoteConfig = useUIStore((s) => s.onOpenRemoteConfig);
  const onPublish = useUIStore((s) => s.onOpenRepositoryPublication);
  const publishing = useUIStore((s) => s.isRepositoryPublicationOpen);
  const configuringRemotes = useUIStore((s) => s.isRemoteConfigOpen);
  const remoteCollapsed = useUIStore((s) => s.isRemotePanelCollapsed);
  const toggleRemote = useUIStore((s) => s.onToggleRemotePanelCollapsed);
  const [globalCollapsed, setGlobalCollapsed] = useState(false);
  const collapsed = local ? remoteCollapsed : globalCollapsed;
  const target = useRepositoryHosting(activeRepo);
  const open = (section: HostingSection) => {
    setActiveTab('hosting', () => {
      if (local && section !== 'repositories') state.select(target.repository);
      state.navigate(section);
    });
  };
  const unique = target.endpoints.filter(
    (endpoint, index, all) =>
      all.findIndex(
        (candidate) =>
          candidate.remoteName === endpoint.remoteName &&
          candidate.repository?.connectionId === endpoint.repository?.connectionId &&
          candidate.repository?.repositoryId === endpoint.repository?.repositoryId &&
          candidate.repository?.fullPath === endpoint.repository?.fullPath,
      ) === index,
  );
  const connection = state.connections.find((candidate) => candidate.id === target.repository?.ref.connectionId);
  const labels = hostingRepositoryLabels(connection?.provider, target.repository?.capabilities, t);
  const link = (section: HostingSection, label: string, icon: ReactNode) => (
    <RepoSidebarLink label={label} icon={icon} current={activeTab === 'hosting' && state.section === section} onOpen={() => open(section)} />
  );
  return (
    <RepoCard className="hosting-sidebar">
      <RepoCardHeader
        title={t('ui.hostingSidebar.hosting')}
        collapsed={collapsed}
        onToggleCollapsed={local ? toggleRemote : () => setGlobalCollapsed((value) => !value)}
        toggleTitle={collapsed ? t('ui.hostingSidebar.expandHosting') : t('ui.hostingSidebar.collapseHosting')}
        actions={
          <IconButton
            size="xs"
            aria-label={t('ui.hostingSidebar.refreshHosting')}
            icon={<RefreshCw size={13} />}
            disabled={target.loading}
            onClick={state.refresh}
          />
        }
      />
      {!collapsed && (
        <RepoCardContent className="hosting-sidebar__content">
          {local && (
            <HostingSidebarTarget
              repository={target.repository}
              browserUrl={target.browserUrl}
              remoteName={target.remoteName}
              endpoints={unique}
              connections={state.connections}
              loading={target.loading}
              error={target.error}
              choose={(endpoint) => void target.choose(endpoint).catch((error: Error) => onToast(error.message, true))}
            />
          )}
          {local && target.repository && (
            <nav className="repo-sidebar-links" aria-label={t('ui.hostingSidebar.hostingFeaturesForThisRepository')}>
              {link('overview', t('ui.hostingRepositoryDetail.overview'), <LayoutDashboard size={14} />)}
              {link('changes', labels.changes, <GitPullRequest size={14} />)}
              {link('ci', labels.ci, <Workflow size={14} />)}
              {link('releases', labels.releases, <Tag size={14} />)}
            </nav>
          )}
          <nav className="repo-sidebar-links hosting-sidebar__management" aria-label={t('ui.hostingSidebar.hostingManagement')}>
            <span className="hosting-sidebar__group-label">{t('ui.hostingSidebar.manage')}</span>
            {activeRepo && onPublish && (
              <RepoSidebarLink label={t('ui.hostingSidebar.publishRepository')} icon={<UploadCloud size={14} />} onOpen={onPublish} current={publishing} />
            )}
            {activeRepo && (
              <RepoSidebarLink
                label={t('ui.hostingSidebar.remoteConfiguration')}
                icon={<Settings2 size={14} />}
                onOpen={onOpenRemoteConfig}
                current={configuringRemotes}
              />
            )}
            {link('repositories', t('ui.hostingSidebar.repositoryCatalog'), <BookOpen size={14} />)}
            {!local && link('connections', t('ui.hostingSidebar.accountsServers'), <Server size={14} />)}
          </nav>
        </RepoCardContent>
      )}
    </RepoCard>
  );
}
