import { useEffect, useState } from 'react';
import { ArrowLeft, Download, ExternalLink, FolderGit2, GitFork, GitPullRequest, LayoutDashboard, Tag, Workflow } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { hostingClient } from '@/services/hostingClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { useGitStore } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingCapabilities } from '@/types/hostingDtos';
import { useHostingState, hostedRepositoryKey, providerLabels } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { useRepositoryHosting } from './useRepositoryHosting';
import { hostingRepositoryLabels } from './hostingLabels';
import { HostingChangeRequests } from './HostingChangeRequests';
import { HostingCiPanel } from './HostingCiPanel';
import { HostingReleases } from './HostingReleases';
import { HostingRepositoryOverview } from './HostingRepositoryOverview';
import { HostingForkDialog } from './HostingForkDialog';
import { HostingActiveRepositoryMark, HostingRepositoryIcon, hostingLocalRepositoryIdentity } from './HostingRepositoryIdentity';

export function HostingRepositoryDetail({
  repository,
  onClone,
  cloneBusy = false,
  localPaths = [],
  onActivateLocal,
}: {
  repository: HostedRepository;
  onClone?: (repository: HostedRepository, useSsh?: boolean) => void;
  cloneBusy?: boolean;
  localPaths?: string[];
  onActivateLocal?: (path: string) => void;
}) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const state = useHostingState();
  const activeRepo = useGitStore((s) => s.activeRepo);
  const local = useRepositoryHosting(activeRepo);
  const task = useHostingTask(hostedRepositoryKey(repository));
  const { run } = task;
  const [capabilities, setCapabilities] = useState<HostingCapabilities | null>(repository.capabilities ?? null);
  const [forkOpen, setForkOpen] = useState(false);
  useEffect(() => {
    void run(() => hostingClient.request('capabilities', { connectionId: repository.ref.connectionId, repository: repository.ref }), setCapabilities);
  }, [repository, state.revision, run]);
  const endpoint = local.endpoints.find(
    (e) =>
      e.repository?.connectionId === repository.ref.connectionId &&
      e.repository?.repositoryId === repository.ref.repositoryId &&
      e.repository?.fullPath === repository.ref.fullPath,
  );
  const localPath = endpoint ? activeRepo : null;
  const localIdentity = hostingLocalRepositoryIdentity(localPath ? [localPath, ...localPaths] : localPaths, activeRepo);
  const connection = state.connections.find((c) => c.id === repository.ref.connectionId);
  const labels = hostingRepositoryLabels(connection?.provider, capabilities, t);
  const section = ['changes', 'ci', 'releases'].includes(state.section) ? state.section : 'overview';
  return (
    <section className="hosting-detail">
      <div className="hosting-detail__back">
        <Button variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => state.navigate('repositories')}>
          {t('ui.hostingRepositoryDetail.allRepositories')}
        </Button>
      </div>
      <header className="hosting-page-header hosting-detail__header">
        <div className="hosting-detail__identity">
          <HostingRepositoryIcon path={localIdentity.path} name={repository.name} size={32} />
          <div>
            <div className="hosting-detail__account">
              <StatusBadge tone="accent">{connection ? providerLabels[connection.provider] : t('ui.hostingRepositoryDetail.hosting')}</StatusBadge>
              {localIdentity.isActive && <HostingActiveRepositoryMark />}
              <span>{connection?.label}</span>
              {connection && (
                <span className="hosting-detail__server" title={connection.baseUrl}>
                  {connection.baseUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </span>
              )}
            </div>
            <h1>{repository.fullName}</h1>
            <p>{repository.description || t('ui.hostingRepositoryDetail.noDescriptionAvailable')}</p>
          </div>
        </div>
        <div className="hosting-header-actions">
          <Button variant="ghost" icon={<ExternalLink size={14} />} onClick={() => void openExternalUrl(repository.htmlUrl)}>
            {t('ui.hostingRepositoryDetail.openInBrowser')}
          </Button>
          {onClone && (
            <Button
              icon={<Download size={14} />}
              aria-label={t('ui.hostingRepositoryDetail.cloneThisRepository')}
              disabled={cloneBusy}
              onClick={() => onClone(repository)}
            >
              {t('ui.hostingRepositoryDetail.clone')}
            </Button>
          )}
          {onClone && repository.sshUrl && (
            <Button aria-label={t('ui.hostingRepositoryDetail.cloneThisRepositoryWithSsh')} disabled={cloneBusy} onClick={() => onClone(repository, true)}>
              SSH
            </Button>
          )}
          {capabilities?.fork && (
            <Button icon={<GitFork size={14} />} disabled={task.busy} onClick={() => setForkOpen(true)}>
              {t('ui.hostingRepositoryDetail.fork')}
            </Button>
          )}
        </div>
      </header>
      {endpoint && (
        <div className="hosting-detail__binding">
          <FolderGit2 size={14} />
          <span title={activeRepo ?? ''}>{activeRepo}</span>
          <Button size="xs" disabled={task.busy} onClick={() => void task.run(() => local.choose(endpoint))}>
            {t('ui.hostingRepositoryDetail.setAsHostingTargetForLocalRepository')}
          </Button>
        </div>
      )}
      {capabilities?.reason && (
        <p className="hosting-notice" role="status">
          {capabilities.reason}
        </p>
      )}
      <div className="hosting-detail__tabs">
        <SegmentedControl
          ariaLabel={t('ui.hostingRepositoryDetail.repositorySections')}
          value={section}
          onChange={state.navigate}
          options={[
            {
              value: 'overview',
              label: (
                <>
                  <LayoutDashboard size={14} />
                  {t('ui.hostingRepositoryDetail.overview')}
                </>
              ),
            },
            {
              value: 'changes',
              label: (
                <>
                  <GitPullRequest size={14} />
                  {labels.changes}
                </>
              ),
            },
            {
              value: 'ci',
              label: (
                <>
                  <Workflow size={14} />
                  {labels.ci}
                </>
              ),
            },
            {
              value: 'releases',
              label: (
                <>
                  <Tag size={14} />
                  {labels.releases}
                </>
              ),
            },
          ]}
        />
      </div>
      <div className={`hosting-detail__content${section === 'overview' ? ' hosting-detail__content--overview' : ''}`}>
        {section === 'overview' ? (
          <HostingRepositoryOverview
            repository={repository}
            connection={connection}
            localPaths={localPaths}
            activeRepo={activeRepo}
            onActivateLocal={onActivateLocal}
            busy={cloneBusy}
          />
        ) : (
          capabilities &&
          (section === 'ci' ? (
            <HostingCiPanel repository={repository} capabilities={capabilities} repoPath={localIdentity.path} />
          ) : section === 'releases' ? (
            <HostingReleases repository={repository} capabilities={capabilities} repoPath={localPath} localPaths={localPaths} onClone={onClone} />
          ) : (
            <HostingChangeRequests repository={repository} capabilities={capabilities} repoPath={localPath} />
          ))
        )}
      </div>
      {task.busy && (
        <p className="hosting-notice" role="status">
          {t('ui.common.loading')}
        </p>
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
      {capabilities?.fork && <HostingForkDialog repository={repository} capabilities={capabilities} open={forkOpen} onClose={() => setForkOpen(false)} />}
    </section>
  );
}
