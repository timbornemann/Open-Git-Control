import React, { useCallback, useMemo, useState } from 'react';
import { Download, FolderGit2, FolderPlus, Loader2, MoreHorizontal, Pin, Search } from 'lucide-react';
import type { RepoSortByDto } from '@/types/appDtos';
import { useRepositoryContext, useUIContext } from '@/contexts/AppStateContext';
import { useCachedRepoOrigins } from '@/hooks/useRepoOrigins';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import { LocalRepositoryContextMenu, type LocalRepositoryMenuState } from './LocalRepositoryContextMenu';
import { repoName, selectLocalRepositories } from './localRepositorySelectors';
import { RepositoryIcon } from '@/components/repository-icon/RepositoryIcon';
import { useRepositoryActivityVisibility } from '@/hooks/useRepositoryActivityVisibility';
import { useCatalogResize } from '@/hooks/useCatalogResize';
import { useRepositorySearchFocus } from '@/hooks/useRepositorySearchFocus';

export const LocalRepositoriesView: React.FC = () => {
  const repository = useRepositoryContext();
  const ui = useUIContext();
  const { t, locale } = useI18n();
  const lastOpenedFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }), [locale]);
  const showToast = useAppToast();
  const [search, setSearch] = useState('');
  const searchRef = useRepositorySearchFocus(setSearch);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [menu, setMenu] = useState<LocalRepositoryMenuState | null>(null);
  const [switchingPath, setSwitchingPath] = useState<string | null>(null);
  const origins = useCachedRepoOrigins(repository.openRepos);
  const visible = useMemo(
    () => selectLocalRepositories(repository.openRepos, repository.repoMeta, search, pinnedOnly),
    [repository.openRepos, repository.repoMeta, search, pinnedOnly],
  );
  const visibilityRef = useRepositoryActivityVisibility<HTMLElement>(visible);
  useCatalogResize(visibilityRef);
  const closeMenu = useCallback(() => setMenu(null), []);
  const menuPath = menu && repository.openRepos.includes(menu.path) ? menu.path : null;
  const sortOptions: Array<{ value: RepoSortByDto; label: string }> = [
    { value: 'lastOpenedDesc', label: t('generated.components.sidebar.repolist.last_opened_6ece1ffe') },
    { value: 'nameAsc', label: t('generated.components.sidebar.repolist.name_a_z_fcdceb45') },
    { value: 'nameDesc', label: t('generated.components.sidebar.repolist.name_z_a_f90e4631') },
    { value: 'createdAtDesc', label: t('generated.components.sidebar.repolist.created_new_old_3f1c4e45') },
    { value: 'createdAtAsc', label: t('generated.components.sidebar.repolist.created_old_new_2f916185') },
  ];

  const openRepoTab = async (path: string, config?: 'run' | 'remote' | 'allowlist' | 'publish' | 'analytics') => {
    if (switchingPath) return;
    setSwitchingPath(path);
    try {
      const activated = await repository.onSwitchRepo(path);
      if (!activated) return;
      if (config === 'analytics') ui.onOpenRepositoryAnalytics?.();
      else if (config === 'run') ui.onOpenRunConfig();
      else if (config === 'remote') ui.onOpenRemoteConfig();
      else if (config === 'allowlist') ui.onOpenSecretScanAllowlist();
      else if (config === 'publish') ui.onOpenRepositoryPublication?.();
      else repository.onOpenRepoWorkspace();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('ui.localRepositoriesView.couldNotOpenTheRepository'), true);
    } finally {
      setSwitchingPath(null);
    }
  };

  return (
    <main className="local-repositories-view" ref={visibilityRef}>
      <header className="local-repositories-view__hero">
        <div>
          <span className="local-repositories-view__eyebrow">{t('ui.localRepositoriesView.localWorkspace')}</span>
          <h1>{t('sidebar.localRepos')}</h1>
          <p>{t('ui.localRepositoriesView.yourSavedWorkingDirectoriesInOnePlace')}</p>
        </div>
        <div className="local-repositories-view__hero-actions">
          <button type="button" data-tutorial="repo-add" onClick={repository.onOpenFolder}>
            <FolderPlus size={16} /> {t('ui.localRepositoriesView.addRepository')}
          </button>
          <button type="button" data-tutorial="repo-clone" onClick={repository.onCloneByUrl}>
            <Download size={16} /> {t('ui.localRepositoriesView.clone')}
          </button>
        </div>
      </header>
      <div className="local-repositories-view__toolbar">
        <label className="local-repositories-view__search">
          <Search size={16} />
          <input
            ref={searchRef}
            type="search"
            data-tutorial="repo-search"
            aria-label={t('ui.localRepositoriesView.searchLocalRepositories')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('ui.localRepositoriesView.searchNameOrPath')}
          />
        </label>
        <button
          type="button"
          data-tutorial="repo-pinned-filter"
          className={pinnedOnly ? 'is-selected' : ''}
          aria-pressed={pinnedOnly}
          onClick={() => setPinnedOnly((value) => !value)}
        >
          <Pin size={14} /> {t('ui.localRepositoriesView.pinned')}
        </button>
        <select
          data-tutorial="repo-sort"
          aria-label={t('generated.components.sidebar.repolist.repository_sort_order_4a096d7e')}
          value={repository.repoSortBy}
          onChange={(event) => repository.onSetRepoSortBy(event.target.value as RepoSortByDto)}
        >
          {sortOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="local-repositories-view__results" role="status">
        <span>{t('ui.localRepositoriesView.visibleRepositoryCount', { visible: visible.length, total: repository.openRepos.length })}</span>
        {repository.isRestoringRepos && (
          <span className="local-repositories-view__restoring">
            <Loader2 size={13} className="spin" /> {t('ui.localRepositoriesView.checkingSavedEntries')}
          </span>
        )}
      </div>
      <div className="local-repositories-view__scroll" role="region" aria-label={t('ui.localRepositoriesView.localRepositoryList')} tabIndex={0}>
        {visible.length > 0 ? (
          <div className="local-repositories-view__list">
            {visible.map((path) => {
              const isActive = path === repository.activeRepo;
              const pinned = Boolean(repository.repoMeta[path]?.pinned);
              const lastOpened = repository.repoMeta[path]?.lastOpened;
              const lastOpenedTime = lastOpened && Number.isFinite(lastOpened) ? new Date(lastOpened).getTime() : NaN;
              const origin = origins[path];
              const name = repoName(path);
              return (
                <article
                  key={path}
                  data-repository-activity-path={path}
                  className={`local-repositories-view__row${isActive ? ' is-active' : ''}`}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setMenu({ x: event.clientX, y: event.clientY, path });
                  }}
                >
                  <span className="local-repositories-view__signet" aria-hidden="true">
                    <RepositoryIcon repoPath={path} name={name} size={30} />
                  </span>
                  <button type="button" className="local-repositories-view__row-main" onClick={() => void openRepoTab(path)} disabled={switchingPath !== null}>
                    <span className="local-repositories-view__row-title">
                      <strong>{name}</strong>
                      {isActive && <small>{t('ui.localRepositoriesView.active')}</small>}
                    </span>
                    <span className="local-repositories-view__path" title={path}>
                      {path}
                    </span>
                    {origin && (
                      <span className="local-repositories-view__origin" title={origin}>
                        {t('ui.localRepositoriesView.repositoryOrigin', { origin })}
                      </span>
                    )}
                  </button>
                  <span className="local-repositories-view__last-opened">
                    <small>{t('ui.localRepositoriesView.lastOpened')}</small>
                    {Number.isFinite(lastOpenedTime) ? lastOpenedFormat.format(lastOpenedTime) : t('utils.display.noValue')}
                  </span>
                  <button
                    type="button"
                    className={`local-repositories-view__row-action${pinned ? ' is-pinned' : ''}`}
                    data-tutorial="repo-pin"
                    aria-label={pinned ? t('ui.localRepositoriesView.nameRemovePin', { name }) : t('ui.localRepositoriesView.namePin', { name })}
                    aria-pressed={pinned}
                    onClick={() => repository.onToggleRepoPin(path)}
                  >
                    <Pin size={16} fill={pinned ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    className="local-repositories-view__row-action"
                    data-tutorial="repo-menu"
                    aria-label={t('ui.localRepositoriesView.actionsForName', { name })}
                    onClick={(event) => {
                      const rect = event.currentTarget.getBoundingClientRect();
                      setMenu({ x: rect.right, y: rect.bottom, path });
                    }}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </article>
              );
            })}
          </div>
        ) : repository.isRestoringRepos && repository.openRepos.length === 0 ? (
          <div className="local-repositories-view__placeholder" aria-label={t('ui.localRepositoriesView.restoringRepositories')}>
            <span />
            <span />
            <span />
          </div>
        ) : (
          <div className="local-repositories-view__empty">
            <FolderGit2 size={28} />
            <strong>
              {repository.openRepos.length === 0 ? t('ui.localRepositoriesView.noRepositoriesSavedYet') : t('ui.localRepositoriesView.noMatchingRepositories')}
            </strong>
            {repository.openRepos.length === 0 && (
              <button type="button" onClick={repository.onOpenFolder}>
                {t('ui.localRepositoriesView.addRepository2')}
              </button>
            )}
          </div>
        )}
      </div>
      {menu && menuPath && (
        <LocalRepositoryContextMenu
          menu={menu}
          origin={origins[menuPath]}
          pinned={Boolean(repository.repoMeta[menuPath]?.pinned)}
          onClose={closeMenu}
          onOpenRepoTab={(path) => void openRepoTab(path)}
          onOpenRepositoryAnalytics={ui.onOpenRepositoryAnalytics ? (path) => void openRepoTab(path, 'analytics') : undefined}
          onOpenRunConfig={(path) => void openRepoTab(path, 'run')}
          onOpenSecretScanAllowlist={(path) => void openRepoTab(path, 'allowlist')}
          onOpenRemoteConfig={(path) => void openRepoTab(path, 'remote')}
          onPublishRepository={(path) => void openRepoTab(path, 'publish')}
          onTogglePin={repository.onToggleRepoPin}
          onRemove={repository.onCloseRepo}
        />
      )}
    </main>
  );
};
