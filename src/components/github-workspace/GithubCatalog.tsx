import { usePreloadIntent } from '@/data/usePreloadIntent';
import { preloadGithubRepository } from '@/legacy/github/preloading';
import { DataPlaceholder } from '@/components/common/DataPlaceholder';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Download, LockKeyhole, Plus, Search, Star, FolderGit2 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { GitHubRepositoryDto } from '@/types/githubDtos';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { toRepoIdentity } from '@/components/layout/sidebar/useGithubRepoOriginMap';
import { selectGithubCatalogRepos } from './githubCatalogSelectors';
import { GithubRepoContextMenu, type GithubRepoContextMenuState } from './GithubRepoContextMenu';

type Props = {
  repos: GitHubRepositoryDto[];
  localRepos: Map<string, string[]>;
  pinnedIds: Set<number>;
  online: boolean;
  loading: boolean;
  hasData?: boolean;
  onOpen: (repo: GitHubRepositoryDto) => void;
  onOpenLocalTab: (path: string) => void;
  onTogglePin: (repo: GitHubRepositoryDto) => void;
  onClone: (repo: GitHubRepositoryDto) => void;
  onCreate: () => void;
};

export const GithubCatalog: React.FC<Props> = ({
  repos,
  localRepos,
  pinnedIds,
  online,
  loading,
  hasData = repos.length > 0,
  onOpen,
  onOpenLocalTab,
  onTogglePin,
  onClone,
  onCreate,
}) => {
  const { t, locale } = useI18n();
  const updatedDateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }), [locale]);
  const openExternalUrl = useOpenExternalUrl();
  const intent = usePreloadIntent();
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState<'all' | 'local' | 'remote'>('all');
  const [visibility, setVisibility] = useState<'all' | 'public' | 'private'>('all');
  const [sort, setSort] = useState<'updated' | 'name'>('updated');
  const [contextMenu, setContextMenu] = useState<GithubRepoContextMenuState | null>(null);
  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const visible = useMemo(
    () => selectGithubCatalogRepos(repos, localRepos, pinnedIds, { search, location, visibility, sort, locale }),
    [repos, localRepos, pinnedIds, search, location, visibility, sort, locale],
  );
  const menuRepo = contextMenu ? visible.find((repo) => repo.id === contextMenu.repo.id && repo.htmlUrl === contextMenu.repo.htmlUrl) : undefined;
  const menuPaths = menuRepo ? localRepos.get(toRepoIdentity(menuRepo.htmlUrl) || '') || [] : [];

  useEffect(() => {
    if (contextMenu && !menuRepo) setContextMenu(null);
  }, [contextMenu, menuRepo]);

  return (
    <div className="github-workspace__inner github-workspace__inner--catalog">
      <div className="github-workspace__hero">
        <div>
          <span className="github-workspace__eyebrow">{t('ui.githubCatalog.githubWorkspace')}</span>
          <h1>{t('ui.githubCatalog.repositories')}</h1>
          <p>{t('ui.githubCatalog.yourRepositoriesPullRequestsAndActionsIn')}</p>
        </div>
        {online && (
          <button className="github-workspace__primary" onClick={onCreate}>
            <Plus size={16} /> {t('ui.githubCatalog.newRepository')}
          </button>
        )}
      </div>
      <div className="github-workspace__toolbar">
        <label className="github-workspace__search">
          <Search size={16} />
          <input
            aria-label={t('ui.githubCatalog.searchRepositories')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('ui.githubCatalog.searchRepositories2')}
          />
        </label>
        <select aria-label={t('ui.githubCatalog.localStatus')} value={location} onChange={(event) => setLocation(event.target.value as typeof location)}>
          <option value="all">{t('ui.githubCatalog.localRemote')}</option>
          <option value="local">{t('ui.githubCatalog.availableLocally')}</option>
          <option value="remote">{t('ui.githubCatalog.remoteOnly')}</option>
        </select>
        <select aria-label={t('ui.githubCatalog.visibility')} value={visibility} onChange={(event) => setVisibility(event.target.value as typeof visibility)}>
          <option value="all">{t('ui.githubCatalog.allVisibility')}</option>
          <option value="public">{t('ui.githubCatalog.public')}</option>
          <option value="private">{t('ui.githubCatalog.private')}</option>
        </select>
        <select aria-label={t('ui.githubCatalog.sortOrder')} value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
          <option value="updated">{t('ui.githubCatalog.recentlyUpdated')}</option>
          <option value="name">{t('ui.githubCatalog.nameAZ')}</option>
        </select>
      </div>
      <div className="github-workspace__results" role="status">
        {t('ui.githubCatalog.repositories2', {
          count: repos.length,
          visible: visible.length.toLocaleString(locale),
          total: repos.length.toLocaleString(locale),
        })}
        {loading && hasData ? t('ui.githubCatalog.updatingInBackground2') : ''}
      </div>
      <div className="github-workspace__repo-scroll" role="region" aria-label={t('ui.githubCatalog.repositoryList')} tabIndex={0}>
        {visible.length === 0 ? (
          !hasData && loading ? (
            <DataPlaceholder />
          ) : (
            <div className="github-workspace__empty">{t('ui.githubCatalog.noMatchingRepositoriesFound')}</div>
          )
        ) : (
          <div className="github-workspace__grid">
            {visible.map((repo) => {
              const paths = localRepos.get(toRepoIdentity(repo.htmlUrl) || '') || [];
              const updatedTime = repo.updatedAt ? new Date(repo.updatedAt).getTime() : NaN;
              return (
                <article
                  className="github-repo-card"
                  key={repo.id}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setContextMenu({ x: event.clientX, y: event.clientY, repo });
                  }}
                >
                  <span className="github-repo-card__signet" aria-hidden="true">
                    <FolderGit2 size={18} />
                  </span>
                  <button
                    className="github-repo-card__main"
                    onClick={() => onOpen(repo)}
                    onMouseEnter={() =>
                      online &&
                      intent.hover(async () => {
                        const [owner, name] = repo.fullName.split('/');
                        preloadGithubRepository(owner, name);
                      })
                    }
                    onMouseLeave={intent.cancel}
                    onFocus={() =>
                      online &&
                      intent.focus(async () => {
                        const [owner, name] = repo.fullName.split('/');
                        preloadGithubRepository(owner, name);
                      })
                    }
                  >
                    <span className="github-repo-card__identity">
                      <span className="github-repo-card__owner">{repo.fullName.split('/')[0]}</span>
                      <strong>{repo.name}</strong>
                    </span>
                    <span className="github-repo-card__description">{repo.description || t('ui.githubCatalog.noDescriptionAvailable')}</span>
                  </button>
                  <div className="github-repo-card__meta">
                    <span>
                      {repo.private ? <LockKeyhole size={13} /> : <span className="github-repo-card__public-dot" />}{' '}
                      {repo.private ? t('ui.githubCatalog.private') : t('ui.githubCatalog.public')}
                    </span>
                    <span>
                      <FolderGit2 size={13} />{' '}
                      {paths.length ? t('ui.githubCatalog.pathsCountLocal', { pathsCount: paths.length }) : t('ui.githubCatalog.remoteOnly')}
                    </span>
                  </div>
                  <span className="github-repo-card__updated">
                    {Number.isFinite(updatedTime) ? updatedDateFormat.format(updatedTime) : t('utils.display.noValue')}
                  </span>
                  <div className="github-repo-card__actions">
                    <button
                      className={`github-repo-card__pin${pinnedIds.has(repo.id) ? ' is-pinned' : ''}`}
                      disabled={!online}
                      onClick={() => onTogglePin(repo)}
                      aria-label={pinnedIds.has(repo.id) ? t('ui.githubCatalog.removePin') : t('ui.githubCatalog.pinRepository')}
                      aria-pressed={pinnedIds.has(repo.id)}
                    >
                      <Star size={16} fill={pinnedIds.has(repo.id) ? 'currentColor' : 'none'} />
                    </button>
                    {online && !paths.length && (
                      <button
                        aria-label={t('ui.githubCatalog.cloneName', { name: repo.name })}
                        title={t('ui.githubCatalog.clone')}
                        onClick={() => onClone(repo)}
                      >
                        <Download size={15} />
                      </button>
                    )}
                    <button
                      aria-label={t('ui.githubCatalog.openNameOnGitHub', { name: repo.name })}
                      title={t('ui.githubCatalog.openOnGitHub')}
                      onClick={() => void openExternalUrl(repo.htmlUrl)}
                    >
                      <ArrowUpRight size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
      {contextMenu && menuRepo && (
        <GithubRepoContextMenu
          menu={contextMenu}
          localPaths={menuPaths}
          online={online}
          pinned={pinnedIds.has(menuRepo.id)}
          onClose={closeContextMenu}
          onOpenDetails={onOpen}
          onOpenLocalTab={onOpenLocalTab}
          onClone={onClone}
          onTogglePin={onTogglePin}
        />
      )}
    </div>
  );
};
