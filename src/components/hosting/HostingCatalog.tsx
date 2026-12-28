import { Download, FolderGit2, GitBranch, Globe, Lock, Search, Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import { useRepositorySearchFocus } from '@/hooks/useRepositorySearchFocus';
import { hostedRepositoryKey, providerLabels, useHostingState } from './hostingState';
import type { useHostingCatalog } from './useHostingCatalog';
import { localRepositoryKey } from './useLocalHostingRepositories';
import { HostingActiveRepositoryMark, HostingRepositoryIcon, hostingLocalRepositoryIdentity, isActiveHostingClone } from './HostingRepositoryIdentity';
import type { HostingProvider } from '@/types/hostingDtos';

export function HostingCatalog({ catalog }: { catalog: ReturnType<typeof useHostingCatalog> }) {
  const { t, locale } = useI18n();
  const state = useHostingState();
  const searchRef = useRepositorySearchFocus(catalog.setSearch);
  const { activeRepo, repositories, connections, clones, task, pins, togglePin, activateLocal, clone, loadMore } = catalog;
  return (
    <>
      <div className="hosting-filters hosting-catalog-toolbar">
        <label className="hosting-search">
          <Search size={16} aria-hidden="true" />
          <TextField
            ref={searchRef}
            aria-label={t('ui.hostingCatalog.searchRepositories')}
            placeholder={t('ui.hostingCatalog.searchRepositories2')}
            value={catalog.search}
            onChange={(event) => catalog.setSearch(event.target.value)}
          />
        </label>
        <select
          aria-label={t('ui.hostingCatalog.filterProvider')}
          value={catalog.providerFilter}
          onChange={(event) => catalog.setProviderFilter(event.target.value as HostingProvider | '')}
        >
          <option value="">{t('ui.hostingCatalog.allProviders')}</option>
          {Object.entries(providerLabels).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <select
          aria-label={t('ui.hostingCatalog.filterServerAndAccount')}
          value={state.connectionFilter}
          onChange={(event) => state.setConnectionFilter(event.target.value)}
        >
          <option value="">{t('ui.hostingCatalog.allAccountsServers')}</option>
          {connections.map((connection) => (
            <option key={connection.id} value={connection.id}>
              {connection.label} · {connection.username ?? connection.baseUrl}
            </option>
          ))}
        </select>
      </div>
      <div className="hosting-results" role="status">
        {t('ui.counts.repositories', { count: repositories.length, value: repositories.length.toLocaleString(locale) })}
        {catalog.refreshing && t('ui.hostingCatalog.updating2')}
      </div>
      <div className="hosting-catalog">
        {repositories.map((repo) => {
          const connection = connections.find((c) => c.id === repo.ref.connectionId);
          const paths = clones[localRepositoryKey(repo.ref)] ?? [];
          const local = hostingLocalRepositoryIdentity(paths, activeRepo);
          const pinned = pins.includes(hostedRepositoryKey(repo));
          return (
            <article
              className={`hosting-repo-card${local.isActive ? ' is-active' : ''}`}
              aria-current={local.isActive ? 'true' : undefined}
              key={hostedRepositoryKey(repo)}
            >
              <div className="hosting-repo-card__heading">
                <HostingRepositoryIcon path={local.path} name={repo.name} />
                <Button
                  variant="ghost"
                  className="hosting-repository-title"
                  aria-label={repo.fullName}
                  title={repo.fullName}
                  onClick={() => state.select(repo)}
                >
                  <span className="hosting-repo-card__namespace">{repo.fullName.substring(0, repo.fullName.lastIndexOf('/'))}</span>
                  <strong>{repo.name}</strong>
                  {local.isActive && <HostingActiveRepositoryMark />}
                </Button>
                <IconButton
                  icon={<Star size={15} fill={pinned ? 'currentColor' : 'none'} />}
                  aria-label={pinned ? t('ui.hostingCatalog.unpinRepository') : t('ui.hostingCatalog.pinRepository')}
                  aria-pressed={pinned}
                  onClick={() => togglePin(repo)}
                />
              </div>
              <div className="hosting-repo-card__meta">
                <StatusBadge icon={repo.private ? <Lock size={12} /> : <Globe size={12} />}>
                  {repo.private ? t('ui.hostingCatalog.private') : t('ui.hostingCatalog.public')}
                </StatusBadge>
                <StatusBadge tone="accent">{connection ? providerLabels[connection.provider] : t('ui.hostingCatalog.hosting')}</StatusBadge>
                <span className="hosting-repo-card__account" title={connection?.baseUrl}>
                  {connection?.label}
                </span>
              </div>
              <p className="hosting-repo-card__description">{repo.description || t('ui.hostingCatalog.noDescriptionAvailable')}</p>
              <div className="hosting-repo-card__branch">
                <GitBranch size={12} aria-hidden="true" />
                {repo.defaultBranch}
                <span>{paths.length ? t('ui.hostingCatalog.availableLocally') : t('ui.hostingCatalog.remoteOnly')}</span>
              </div>
              {paths.length > 0 && (
                <div className="hosting-local-clones">
                  {paths.map((path) => (
                    <Button
                      variant="ghost"
                      className={`hosting-local-clone${isActiveHostingClone(path, activeRepo) ? ' is-active' : ''}`}
                      aria-label={t('ui.hostingCatalog.openLocalClonePath', { path })}
                      aria-current={isActiveHostingClone(path, activeRepo) ? 'true' : undefined}
                      key={path}
                      disabled={task.busy}
                      icon={<HostingRepositoryIcon path={path} name={repo.name} size={18} />}
                      title={path}
                      onClick={() => activateLocal(path)}
                    >
                      <span className="hosting-local-clone__path">{t('ui.hostingCatalog.openCloneAt', { path })}</span>
                    </Button>
                  ))}
                </div>
              )}
              <div className="hosting-repo-card__actions">
                <Button onClick={() => state.select(repo)}>{t('ui.common.open')}</Button>
                <Button variant="ghost" icon={<Download size={14} />} disabled={task.busy} onClick={() => clone(repo)}>
                  {t('ui.hostingCatalog.clone')}
                </Button>
                {repo.sshUrl && (
                  <Button variant="ghost" disabled={task.busy} onClick={() => clone(repo, true)}>
                    SSH
                  </Button>
                )}
              </div>
            </article>
          );
        })}
      </div>
      {!repositories.length && !catalog.refreshing && !task.busy && (
        <div className="hosting-empty">
          <FolderGit2 size={30} aria-hidden="true" />
          <h3>{t('ui.hostingCatalog.noMatchingRepositories')}</h3>
          <p>{t('ui.hostingCatalog.connectAnAccountOrAdjustTheFilters')}</p>
          <Button onClick={() => state.navigate('connections')}>{t('ui.hostingCatalog.accountsServers')}</Button>
        </div>
      )}
      <div className="hosting-actions">
        {Object.entries(catalog.pages)
          .filter(([, page]) => page.nextCursor)
          .map(([id, page]) => (
            <Button key={id} disabled={task.busy || catalog.refreshing} onClick={() => loadMore(id, page.nextCursor!)}>
              {t('ui.hostingCatalog.loadMoreFrom', { connection: connections.find((c) => c.id === id)?.label ?? '' })}
            </Button>
          ))}
      </div>
    </>
  );
}
