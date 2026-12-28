import { ChevronDown, ExternalLink, Globe, User } from 'lucide-react';
import { IconButton } from '@/components/ui/IconButton';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingConnection, RepositoryEndpoint } from '@/types/hostingDtos';
import { providerLabels } from './hostingState';

type Props = {
  repository: HostedRepository | null;
  browserUrl: string | null;
  remoteName: string;
  endpoints: RepositoryEndpoint[];
  connections: HostingConnection[];
  loading: boolean;
  error: string | null;
  choose: (endpoint: RepositoryEndpoint) => void;
};

export function HostingSidebarTarget({ repository, browserUrl, remoteName, endpoints, connections, loading, error, choose }: Props) {
  const { t } = useI18n();
  const openExternal = useOpenExternalUrl();
  const browserLabel = t('ui.localRepositoryContextMenu.openRemoteInBrowser');
  const connection = connections.find((candidate) => candidate.id === repository?.ref.connectionId);
  const selected = endpoints.findIndex(
    (endpoint) =>
      endpoint.remoteName === remoteName &&
      endpoint.repository?.connectionId === repository?.ref.connectionId &&
      endpoint.repository?.repositoryId === repository?.ref.repositoryId &&
      endpoint.repository?.fullPath === repository?.ref.fullPath,
  );
  return (
    <div className="hosting-sidebar__target">
      {repository ? (
        <div className="hosting-sidebar__provider">
          <Globe size={13} aria-hidden="true" />
          <span>{connection ? providerLabels[connection.provider] : t('ui.hostingSidebarTarget.hosting')}</span>
          <span className="hosting-sidebar__remote" title={remoteName}>
            {remoteName}
          </span>
        </div>
      ) : (
        <p className="hosting-sidebar__hint" role="status">
          {loading ? t('ui.hostingSidebarTarget.loadingHostingTarget') : t('ui.hostingSidebarTarget.chooseAHostingTargetForPrsCi')}
        </p>
      )}
      {(repository || browserUrl) && (
        <div className="hosting-sidebar__repository-row">
          <strong className="hosting-sidebar__repository" title={repository?.fullName ?? browserUrl ?? undefined}>
            {repository?.fullName ?? browserUrl?.replace(/^https:\/\//, '')}
          </strong>
          {browserUrl && (
            <IconButton
              size="xs"
              icon={<ExternalLink size={14} />}
              aria-label={browserLabel}
              title={`${browserLabel}\n${browserUrl}`}
              onClick={() => void openExternal(browserUrl)}
            />
          )}
        </div>
      )}
      {connection && (
        <>
          <span className="hosting-sidebar__server" title={connection.baseUrl}>
            {connection.baseUrl.replace(/^https?:\/\//, '').replace(/\/$/, '')}
          </span>
          <span className="hosting-sidebar__account" title={connection.label}>
            <User size={12} aria-hidden="true" />
            <span>{connection.username ? `@${connection.username}` : connection.label}</span>
          </span>
        </>
      )}
      {(endpoints.length > 1 || (!repository && endpoints.length > 0)) && (
        <label className="hosting-sidebar__target-picker">
          <span>{t('ui.hostingSidebarTarget.switchHostingTarget')}</span>
          <div className="hosting-sidebar__select">
            <select
              aria-label={t('ui.hostingSidebarTarget.hostingTarget')}
              disabled={loading}
              value={selected}
              onChange={(event) => {
                const endpoint = endpoints[Number(event.target.value)];
                if (endpoint) choose(endpoint);
              }}
            >
              {selected < 0 && <option value={-1}>{t('ui.hostingSidebarTarget.selectTarget')}</option>}
              {endpoints.map((endpoint, index) => (
                <option
                  key={`${endpoint.remoteName}-${endpoint.repository?.connectionId}-${endpoint.repository?.repositoryId}-${endpoint.repository?.fullPath}`}
                  value={index}
                >
                  {endpoint.remoteName} ·{' '}
                  {connections.find((account) => account.id === endpoint.repository?.connectionId)?.label ?? endpoint.repository?.fullPath}
                </option>
              ))}
            </select>
            <ChevronDown size={12} aria-hidden="true" />
          </div>
        </label>
      )}
      {error && (
        <p className="hosting-sidebar__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
