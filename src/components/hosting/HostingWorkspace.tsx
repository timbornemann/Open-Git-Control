import { useLayoutEffect, useRef, useState } from 'react';
import { BookOpen, Link, Plus, RefreshCw, Server, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useGitStore, useUIStore } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import { useCatalogResize } from '@/hooks/useCatalogResize';
import { HostingConnections } from './HostingConnections';
import { HostingRepositoryDetail } from './HostingRepositoryDetail';
import { hostedRepositoryKey, useHostingState } from './hostingState';
import { useHostingConnections } from './useHostingConnections';
import { useHostingCatalog } from './useHostingCatalog';
import { HostingCatalog } from './HostingCatalog';
import { HostingRepositoryForms, type HostingRepositoryFormMode } from './HostingRepositoryForms';
import './hosting.css';

export function HostingWorkspace() {
  useHostingConnections();
  const { t } = useI18n();
  const state = useHostingState();
  const activeRepo = useGitStore((s) => s.activeRepo);
  const onOpenRemoteConfig = useUIStore((s) => s.onOpenRemoteConfig);
  const onPublish = useUIStore((s) => s.onOpenRepositoryPublication);
  const catalog = useHostingCatalog();
  const [formMode, setFormMode] = useState<HostingRepositoryFormMode>(null);
  const showDetail = Boolean(state.selected && !['connections', 'remotes'].includes(state.section));
  const scroller = useRef<HTMLDivElement>(null);
  useCatalogResize(scroller);
  const catalogScroll = useRef(0);
  const detailKey = showDetail && state.selected ? hostedRepositoryKey(state.selected) : '';
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = detailKey ? 0 : catalogScroll.current;
  }, [detailKey]);
  const accounts = state.section === 'connections';
  const hasAccount = state.connections.some((connection) => connection.authenticated);
  return (
    <div
      className="hosting-workspace"
      ref={scroller}
      onScroll={(event) => {
        if (!showDetail && !accounts) catalogScroll.current = event.currentTarget.scrollTop;
      }}
    >
      <div className="hosting-workspace__inner">
        {showDetail && state.selected ? (
          <HostingRepositoryDetail
            key={detailKey}
            repository={state.selected}
            cloneBusy={catalog.task.busy}
            onClone={catalog.clone}
            localPaths={catalog.clones[detailKey] ?? []}
            onActivateLocal={catalog.activateLocal}
          />
        ) : (
          <>
            <header className="hosting-page-header">
              <div>
                <span className="hosting-eyebrow">{t('ui.hostingWorkspace.hosting')}</span>
                <h1>{accounts ? t('ui.hostingWorkspace.accountsServers') : t('ui.hostingWorkspace.repositories')}</h1>
                <p>
                  {accounts
                    ? t('ui.hostingWorkspace.yourConnectionsToGitHubForgejoGitLabAnd')
                    : t('ui.hostingWorkspace.yourRepositoriesAcrossProvidersAccountsAndServers')}
                </p>
              </div>
              <div className="hosting-header-actions">
                {activeRepo && (
                  <Button onClick={() => onPublish?.()} icon={<Plus size={14} />}>
                    {t('ui.hostingWorkspace.publishRepository')}
                  </Button>
                )}
                <Button icon={<RefreshCw size={14} />} onClick={state.refresh} disabled={catalog.task.busy || catalog.refreshing}>
                  {t('ui.common.refresh')}
                </Button>
                {!accounts && (
                  <ActionRequirement
                    reason={!hasAccount ? t('ui.hostingWorkspace.creatingARepositoryRequiresASignedIn') : null}
                    remedy={{ label: t('ui.hostingWorkspace.connectAccount'), onClick: () => state.navigate('connections') }}
                  >
                    <Button variant="primary" icon={<Plus size={14} />} onClick={() => setFormMode('create')} disabled={!hasAccount}>
                      {t('ui.hostingWorkspace.newRepository')}
                    </Button>
                  </ActionRequirement>
                )}
              </div>
            </header>
            <div className="hosting-navigation">
              <SegmentedControl
                ariaLabel={t('ui.hostingWorkspace.hostingSections')}
                value={accounts ? 'connections' : 'repositories'}
                onChange={state.navigate}
                options={[
                  {
                    value: 'repositories',
                    label: (
                      <>
                        <BookOpen size={14} />
                        {t('ui.hostingWorkspace.repositories')}
                      </>
                    ),
                  },
                  {
                    value: 'connections',
                    label: (
                      <>
                        <Server size={14} />
                        {t('ui.hostingWorkspace.accountsServers')}
                      </>
                    ),
                  },
                ]}
              />
              <div className="hosting-header-actions">
                {!accounts && (
                  <Button variant="ghost" icon={<Link size={14} />} onClick={() => setFormMode('url')}>
                    {t('ui.hostingWorkspace.openRepositoryByUrl')}
                  </Button>
                )}
                {activeRepo && (
                  <Button variant="ghost" icon={<Settings2 size={14} />} onClick={() => onOpenRemoteConfig()}>
                    {t('ui.hostingWorkspace.remoteConfiguration')}
                  </Button>
                )}
              </div>
            </div>
            {accounts ? (
              <HostingConnections />
            ) : state.section === 'remotes' && activeRepo ? (
              <section className="hosting-empty">
                <Settings2 size={28} />
                <p>{t('ui.hostingWorkspace.remoteSettingsBelongToTheLocalRepository')}</p>
                <Button onClick={() => onOpenRemoteConfig()}>{t('ui.hostingWorkspace.openRemoteConfiguration')}</Button>
              </section>
            ) : (
              <HostingCatalog catalog={catalog} />
            )}
          </>
        )}
        {catalog.task.error && (
          <p className="hosting-error" role="alert">
            {catalog.task.error}
          </p>
        )}
        {showDetail && catalog.task.busy && (
          <p className="hosting-notice" role="status">
            {t('ui.hostingWorkspace.loadingRepository')}
          </p>
        )}
      </div>
      {formMode && <HostingRepositoryForms mode={formMode} onClose={() => setFormMode(null)} />}
    </div>
  );
}
