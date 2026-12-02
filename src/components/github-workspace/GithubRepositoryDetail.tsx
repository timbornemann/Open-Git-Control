import { useResourceState } from '@/data/resourceHooks';
import { preloadGithubRepository } from '@/legacy/github/preloading';
/* eslint-disable complexity -- repository detail coordinates the three intentionally distinct tabs. */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Download, FolderGit2, GitPullRequest, LockKeyhole, Workflow } from 'lucide-react';
import { useI18n } from '@/i18n';
import { createMessageError } from '@/i18nCore';
import { localizeError } from '@/shared/utilityMessages';
import { githubClient } from '@/legacy/github/githubClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import type { GitHubRepositoryDetailsDto, GitHubRepositoryDto } from '@/types/githubDtos';
import { toRepoIdentity } from '@/components/layout/sidebar/useGithubRepoOriginMap';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { GithubPullRequests } from './GithubPullRequests';
import { GithubActions } from './GithubActions';

type Props = {
  repository: GitHubRepositoryDto;
  localRepos: Map<string, string[]>;
  activeRepo: string | null;
  online: boolean;
  warning: string | null;
  onBack: () => void;
  onClone: () => void;
  onActivateLocal: (path: string) => Promise<boolean>;
  onOpenLocal: () => void;
  onOpenReleaseCreator: () => void;
};

export const GithubRepositoryDetail: React.FC<Props> = ({
  repository,
  localRepos,
  activeRepo,
  online,
  warning,
  onBack,
  onClone,
  onActivateLocal,
  onOpenLocal,
  onOpenReleaseCreator,
}) => {
  const { t, locale } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const [owner, repo] = repository.fullName.split('/');
  const [tab, setTab] = useState<'overview' | 'prs' | 'actions'>('overview');
  const [details, setDetails] = useResourceState<GitHubRepositoryDetailsDto | null>('github', 'getRepository', [owner, repo], null);
  const [detailError, setDetailError] = useState<Error | string | null>(null);
  const [activationMessage, setActivationMessage] = useState<Error | string | null>(null);
  const [upstreamDefaultBranch, setUpstreamDefaultBranch] = useState<string | null>(null);
  const localPaths = localRepos.get(toRepoIdentity(repository.htmlUrl) || '') || [];
  const activeLocalPath = localPaths.find((path) => activeRepo && normalizeRepoPathKey(path) === normalizeRepoPathKey(activeRepo)) || null;
  const upstreamUrl = useMemo(
    () => (details?.parent ? `${new URL(repository.htmlUrl).origin}/${details.parent.owner}/${details.parent.repo}` : null),
    [details, repository.htmlUrl],
  );
  const upstreamPaths = upstreamUrl ? localRepos.get(toRepoIdentity(upstreamUrl) || '') || [] : [];
  const activeUpstreamPath = upstreamPaths.find((path) => activeRepo && normalizeRepoPathKey(path) === normalizeRepoPathKey(activeRepo)) || null;
  const [useUpstream, setUseUpstream] = useState(false);
  const target = useUpstream && details?.parent ? details.parent : { owner, repo };
  const targetUrl = useUpstream && upstreamUrl ? upstreamUrl : repository.htmlUrl;

  useEffect(() => {
    setTab('overview');
    setUseUpstream(false);
    setDetailError(null);
    setUpstreamDefaultBranch(null);
    if (!online) return;
    preloadGithubRepository(owner, repo);
    let active = true;
    void githubClient
      .getRepository(owner, repo)
      .then((result) => {
        if (!active) return;
        if (!result.success) throw result.error ? new Error(result.error) : createMessageError('ui.failures.repositoryDetails');
        setDetails(result.data);
      })
      .catch((caught) => {
        if (active) setDetailError(caught instanceof Error ? caught : String(caught));
      });
    return () => {
      active = false;
    };
  }, [repository.id, online, owner, repo, setDetails]);

  useEffect(() => {
    if (!online || !details?.parent) return;
    let active = true;
    void githubClient
      .getRepository(details.parent.owner, details.parent.repo)
      .then((result) => {
        if (active && result.success) setUpstreamDefaultBranch(result.data.defaultBranch);
      })
      .catch(() => {
        /* The branch picker still loads the available upstream branches. */
      });
    return () => {
      active = false;
    };
  }, [online, details?.parent]);

  const activate = async (path: string) => {
    setActivationMessage(null);
    try {
      const activated = await onActivateLocal(path);
      if (!activated) setActivationMessage(createMessageError('ui.githubRepositoryDetail.localSwitchCancelledTheRemoteViewRemains'));
    } catch (caught) {
      setActivationMessage(caught instanceof Error ? caught : String(caught));
    }
  };

  return (
    <div className="github-workspace__inner">
      <div className="github-detail__back">
        <button onClick={onBack}>
          <ArrowLeft size={16} /> {t('ui.githubRepositoryDetail.allRepositories')}
        </button>
      </div>
      <div className="github-detail__hero">
        <div className="github-detail__identity">
          <span className="github-repo-card__signet">
            <FolderGit2 size={23} />
          </span>
          <div>
            <span>{owner}</span>
            <h1>{repo}</h1>
            <p>{repository.description || t('ui.githubRepositoryDetail.noDescriptionAvailable')}</p>
          </div>
        </div>
        <div className="github-detail__hero-actions">
          <button onClick={() => void openExternalUrl(repository.htmlUrl)}>
            <ArrowUpRight size={16} /> GitHub
          </button>
          {online && !localPaths.length && (
            <button onClick={onClone}>
              <Download size={16} /> {t('ui.githubRepositoryDetail.clone')}
            </button>
          )}
          {activeLocalPath && (
            <button onClick={onOpenLocal}>
              <FolderGit2 size={16} /> {t('ui.githubRepositoryDetail.openRepositoryTab')}
            </button>
          )}
        </div>
      </div>
      {(warning || detailError || activationMessage) && (
        <div className="github-workspace__notice" role="status">
          {localizeError(warning || detailError || activationMessage, t)}
        </div>
      )}
      <div className="github-detail__tabs" role="tablist" aria-label={t('ui.githubRepositoryDetail.repositorySections')}>
        <button role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>
          {t('ui.githubRepositoryDetail.overview')}
        </button>
        <button role="tab" aria-selected={tab === 'prs'} disabled={!online} onClick={() => setTab('prs')}>
          <GitPullRequest size={15} /> {t('ui.githubRepositoryDetail.pullRequests')}
        </button>
        <button role="tab" aria-selected={tab === 'actions'} disabled={!online} onClick={() => setTab('actions')}>
          <Workflow size={15} />
          {t('ui.githubRepositoryDetail.actions')}
        </button>
      </div>
      {tab === 'overview' && (
        <div className="github-detail__overview">
          <section className="github-detail__info">
            <h2>{t('ui.githubRepositoryDetail.repository')}</h2>
            <dl>
              <div>
                <dt>{t('ui.githubRepositoryDetail.visibility')}</dt>
                <dd>
                  {repository.private ? (
                    <>
                      <LockKeyhole size={14} /> {t('ui.githubRepositoryDetail.private')}
                    </>
                  ) : (
                    t('ui.githubRepositoryDetail.public')
                  )}
                </dd>
              </div>
              <div>
                <dt>{t('ui.githubRepositoryDetail.updated')}</dt>
                <dd>
                  {repository.updatedAt
                    ? new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(repository.updatedAt))
                    : t('utils.display.noValue')}
                </dd>
              </div>
              <div>
                <dt>{t('ui.githubRepositoryDetail.defaultBranch')}</dt>
                <dd>{details?.defaultBranch || t('utils.display.noValue')}</dd>
              </div>
              <div>
                <dt>{t('ui.githubRepositoryDetail.localStatus')}</dt>
                <dd>
                  {localPaths.length
                    ? t('ui.githubRepositoryDetail.localPathsCountClones', { localPathsCount: localPaths.length })
                    : t('ui.githubRepositoryDetail.remoteOnly')}
                </dd>
              </div>
              {details?.fork && details.parent && (
                <div>
                  <dt>{t('ui.githubRepositoryDetail.fork')}</dt>
                  <dd>
                    {details.parent.owner}/{details.parent.repo}
                  </dd>
                </div>
              )}
            </dl>
          </section>
          <section className="github-detail__info">
            <h2>{t('ui.githubRepositoryDetail.localWork')}</h2>
            {localPaths.length ? (
              <>
                <p>{activeLocalPath ? t('ui.githubRepositoryDetail.aMatchingCloneIsActive') : t('ui.githubRepositoryDetail.activateACloneForLocalActions')}</p>
                <div className="github-detail__local-list">
                  {localPaths.map((path) => (
                    <button key={path} disabled={!online || path === activeLocalPath} onClick={() => void activate(path)}>
                      <FolderGit2 size={15} />
                      <span title={path}>{path.split(/[\\/]/).pop()}</span>
                      {path === activeLocalPath ? t('ui.githubRepositoryDetail.active') : t('ui.githubRepositoryDetail.activate')}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>{t('ui.githubRepositoryDetail.thisRepositoryHasNotBeenClonedLocally')}</p>
            )}
            <div className="github-detail__release">
              <button onClick={online && activeLocalPath ? onOpenReleaseCreator : () => void openExternalUrl(`${repository.htmlUrl}/releases`)}>
                {t('ui.githubRepositoryDetail.releases')} <ArrowUpRight size={14} />
              </button>
              <span>
                {online && activeLocalPath ? t('ui.githubRepositoryDetail.releaseCreatorInRepositoryTab') : t('ui.githubRepositoryDetail.openReleasesOnGitHub')}
              </span>
            </div>
          </section>
        </div>
      )}
      {tab === 'prs' && online && (
        <>
          <div className="github-detail__scope">
            {details?.fork && details.parent && (
              <label>
                <input type="checkbox" checked={useUpstream} onChange={(event) => setUseUpstream(event.target.checked)} />{' '}
                {t('ui.githubRepositoryDetail.showUpstreamPullRequests', { repository: details.parent.owner + '/' + details.parent.repo })}
              </label>
            )}
          </div>
          <GithubPullRequests
            key={`${target.owner}/${target.repo}`}
            owner={target.owner}
            repo={target.repo}
            sourceOwner={owner}
            sourceRepo={repo}
            defaultBranch={useUpstream ? upstreamDefaultBranch || details?.defaultBranch || 'main' : details?.defaultBranch || 'main'}
            activeLocalPath={useUpstream ? activeUpstreamPath : activeLocalPath}
            repositoryUrl={targetUrl}
          />
        </>
      )}
      {tab === 'actions' && online && <GithubActions owner={owner} repo={repo} />}
    </div>
  );
};
