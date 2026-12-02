import { useSourceText } from '@/hooks/useSourceText';
import { useI18n } from '@/i18n';
import { formatTranslated } from '@/shared/formatTranslated';
import { usePreloadIntent } from '@/data/usePreloadIntent';
import { preloadGithubRepository } from '@/legacy/github/preloading';
import { DataPlaceholder } from '@/components/common/DataPlaceholder';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Download, LockKeyhole, Plus, Search, Star, FolderGit2 } from 'lucide-react';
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
  const uiText = useSourceText();
  const { tr, locale } = useI18n();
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
          <span className="github-workspace__eyebrow">{uiText('GITHUB WORKSPACE')}</span>
          <h1>{tr('Repositories', 'Repositories')}</h1>
          <p>{tr('Deine Repositories, Pull Requests und Actions an einem Ort.', 'Your repositories, pull requests and Actions in one place.')}</p>
        </div>
        {online && (
          <button className="github-workspace__primary" onClick={onCreate}>
            <Plus size={16} /> {tr('Neues Repo', 'New repository')}
          </button>
        )}
      </div>
      <div className="github-workspace__toolbar">
        <label className="github-workspace__search">
          <Search size={16} />
          <input
            aria-label={tr('Repositories durchsuchen', 'Search repositories')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={tr('Repos durchsuchen …', 'Search repositories …')}
          />
        </label>
        <select aria-label={tr('Lokaler Status', 'Local status')} value={location} onChange={(event) => setLocation(event.target.value as typeof location)}>
          <option value="all">{tr('Lokal & Remote', 'Local & remote')}</option>
          <option value="local">{tr('Lokal vorhanden', 'Available locally')}</option>
          <option value="remote">{tr('Nur Remote', 'Remote only')}</option>
        </select>
        <select aria-label={tr('Sichtbarkeit', 'Visibility')} value={visibility} onChange={(event) => setVisibility(event.target.value as typeof visibility)}>
          <option value="all">{tr('Alle Sichtbarkeiten', 'All visibility')}</option>
          <option value="public">{tr('Öffentlich', 'Public')}</option>
          <option value="private">{tr('Privat', 'Private')}</option>
        </select>
        <select aria-label={tr('Sortierung', 'Sort order')} value={sort} onChange={(event) => setSort(event.target.value as typeof sort)}>
          <option value="updated">{tr('Zuletzt aktualisiert', 'Recently updated')}</option>
          <option value="name">{tr('Name A–Z', 'Name A–Z')}</option>
        </select>
      </div>
      <div className="github-workspace__results" role="status">
        {visible.length} {tr('von', 'of')} {repos.length} {tr('Repositories', 'repositories')}
        {loading && hasData ? ` · ${tr('Aktualisiere im Hintergrund …', 'Updating in background …')}` : ''}
      </div>
      <div className="github-workspace__repo-scroll" role="region" aria-label={tr('Repository-Liste', 'Repository list')} tabIndex={0}>
        {visible.length === 0 ? (
          !hasData && loading ? (
            <DataPlaceholder />
          ) : (
            <div className="github-workspace__empty">{tr('Keine passenden Repositories gefunden.', 'No matching repositories found.')}</div>
          )
        ) : (
          <div className="github-workspace__grid">
            {visible.map((repo) => {
              const paths = localRepos.get(toRepoIdentity(repo.htmlUrl) || '') || [];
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
                    <span className="github-repo-card__description">
                      {repo.description || tr('Keine Beschreibung vorhanden.', 'No description available.')}
                    </span>
                  </button>
                  <div className="github-repo-card__meta">
                    <span>
                      {repo.private ? <LockKeyhole size={13} /> : <span className="github-repo-card__public-dot" />}{' '}
                      {repo.private ? tr('Privat', 'Private') : tr('Öffentlich', 'Public')}
                    </span>
                    <span>
                      <FolderGit2 size={13} /> {paths.length ? `${paths.length} ${tr('lokal', 'local')}` : tr('Nur Remote', 'Remote only')}
                    </span>
                  </div>
                  <span className="github-repo-card__updated">
                    {repo.updatedAt ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(repo.updatedAt)) : '—'}
                  </span>
                  <div className="github-repo-card__actions">
                    <button
                      className={`github-repo-card__pin${pinnedIds.has(repo.id) ? ' is-pinned' : ''}`}
                      disabled={!online}
                      onClick={() => onTogglePin(repo)}
                      aria-label={pinnedIds.has(repo.id) ? tr('Pin entfernen', 'Remove pin') : tr('Repo anheften', 'Pin repository')}
                      aria-pressed={pinnedIds.has(repo.id)}
                    >
                      <Star size={16} fill={pinnedIds.has(repo.id) ? 'currentColor' : 'none'} />
                    </button>
                    {online && !paths.length && (
                      <button
                        aria-label={formatTranslated(tr, '{0} klonen', 'Clone {0}', repo.name)}
                        title={tr('Klonen', 'Clone')}
                        onClick={() => onClone(repo)}
                      >
                        <Download size={15} />
                      </button>
                    )}
                    <button
                      aria-label={formatTranslated(tr, '{0} auf GitHub öffnen', 'Open {0} on GitHub', repo.name)}
                      title={tr('Auf GitHub öffnen', 'Open on GitHub')}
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
