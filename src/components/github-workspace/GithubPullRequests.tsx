import { DataPlaceholder } from '@/components/common/DataPlaceholder';
import { useResourceState } from '@/data/resourceHooks';
import { resourceKey } from '@/data/clientCache';
import { queryClient } from '@/data/queryClient';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, GitMerge, GitPullRequest, RefreshCw } from 'lucide-react';
import { useI18n } from '@/i18n';
import { localizeError } from '@/shared/utilityMessages';
import { useSettingsContext, useUIContext, useWorkflowContext } from '@/contexts/AppStateContext';
import { githubClient } from '@/legacy/github/githubClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { gitClient } from '@/services/gitClient';
import type { PullRequestDto } from '@/types/githubDtos';

type Props = {
  owner: string;
  repo: string;
  sourceOwner: string;
  sourceRepo: string;
  defaultBranch: string;
  activeLocalPath: string | null;
  repositoryUrl: string;
};

const PAGE_SIZE = 10;

export const GithubPullRequests: React.FC<Props> = ({ owner, repo, sourceOwner, sourceRepo, defaultBranch, activeLocalPath, repositoryUrl }) => {
  const { t, locale } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const ui = useUIContext();
  const workflow = useWorkflowContext();
  const settings = useSettingsContext();
  const [filter, setFilter] = useState<'open' | 'closed' | 'all'>('open');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [prs, setPrs, hasPrs] = useResourceState<PullRequestDto[]>('github', 'getPullRequests', [owner, repo, filter], []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | Error | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [ci, setCi] = useState<Record<number, string>>({});
  const [showCreate, setShowCreate] = useState(false);
  const [sourceBranches, setSourceBranches] = useResourceState<string[]>('github', 'getBranches', [sourceOwner, sourceRepo], []);
  const [baseBranches, setBaseBranches] = useResourceState<string[]>('github', 'getBranches', [owner, repo], []);
  const [head, setHead] = useState('');
  const [base, setBase] = useState(defaultBranch);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setCi({});
    void githubClient
      .getPullRequests(owner, repo, filter)
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.error || t('ui.failures.requestsRead'));
        setPrs(result.data);
      })
      .catch((caught) => {
        if (active) setError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [owner, repo, filter, refreshKey, setPrs, t]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      githubClient.getBranches(sourceOwner, sourceRepo),
      sourceOwner === owner && sourceRepo === repo ? githubClient.getBranches(sourceOwner, sourceRepo) : githubClient.getBranches(owner, repo),
    ])
      .then(([source, target]) => {
        if (!active) return;
        if (source.success) {
          setSourceBranches(source.data);
          setHead(source.data.find((branch) => branch !== defaultBranch) || source.data[0] || '');
        }
        if (target.success) {
          setBaseBranches(target.data);
          setBase(target.data.includes(defaultBranch) ? defaultBranch : target.data[0] || defaultBranch);
        }
      })
      .catch((failure) => {
        if (active) setError(failure instanceof Error ? failure : String(failure));
      });
    return () => {
      active = false;
    };
  }, [owner, repo, sourceOwner, sourceRepo, defaultBranch, setBaseBranches, setSourceBranches]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return prs.filter((pr) => !query || `${pr.title} ${pr.number} ${pr.user} ${pr.head} ${pr.base}`.toLowerCase().includes(query));
  }, [prs, search]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = useMemo(() => filtered.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE), [filtered, page, pages]);

  useEffect(() => {
    let active = true;
    void Promise.all(
      visible
        .filter((pr) => pr.headSha)
        .map(async (pr) => {
          const checks = await githubClient.getStatusChecks({ owner, repo, ref: pr.headSha });
          if (!checks.success) return [pr.number, t('ui.githubPullRequests.ciUnavailable')] as const;
          const states = [
            ...checks.data.checkRuns.map((check) => check.conclusion || check.status),
            ...checks.data.statusContexts.map((status) => status.state),
          ];
          const summary =
            states.length === 0
              ? t('ui.githubPullRequests.noChecks')
              : states.some((state) => ['failure', 'error', 'timed_out', 'action_required'].includes(state))
                ? t('ui.githubPullRequests.ciFailed')
                : states.some((state) => ['pending', 'queued', 'in_progress', 'waiting', 'requested'].includes(state))
                  ? t('ui.githubPullRequests.ciRunning')
                  : t('ui.githubPullRequests.ciPassed');
          return [pr.number, summary] as const;
        }),
    )
      .then((entries) => {
        if (active) setCi((previous) => ({ ...previous, ...Object.fromEntries(entries) }));
      })
      .catch(() => {
        /* CI errors stay local to each row. */
      });
    return () => {
      active = false;
    };
  }, [owner, repo, visible, t]);

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !head || !base || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await githubClient.createPullRequest({
        owner,
        repo,
        title: title.trim(),
        body,
        head: sourceOwner === owner && sourceRepo === repo ? head : `${sourceOwner}:${head}`,
        base,
      });
      if (!result.success) throw new Error(result.error || t('ui.failures.requestCreate'));
      setShowCreate(false);
      setTitle('');
      setBody('');
      setFilter('open');
      setPage(1);
      setRefreshKey((value) => value + 1);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const merge = (pr: PullRequestDto) => {
    if (!pr.headSha) {
      setError(t('ui.githubPullRequests.thePrHeadCouldNotBeVerified'));
      return;
    }
    const execute = async () => {
      setError(null);
      const result = await githubClient.mergePullRequest({ owner, repo, pullNumber: pr.number, mergeMethod: 'merge', expectedHeadSha: pr.headSha });
      if (!result.success) {
        setError(result.error || t('ui.githubPullRequests.mergeFailedThePrHeadMayHave'));
        return;
      }
      setRefreshKey((value) => value + 1);
    };
    if (!settings.settings.confirmDangerousOps) {
      void execute();
      return;
    }
    ui.setConfirmDialog({
      variant: 'danger',
      title: t('ui.githubPullRequests.mergePullRequestNumber', { number: pr.number }),
      message: t('ui.githubPullRequests.prNumberWillBeMergedIntoOwner', { number: pr.number, owner, repo }),
      contextItems: [
        { label: t('ui.githubPullRequests.repository'), value: `${owner}/${repo}` },
        { label: t('ui.githubPullRequests.head'), value: pr.headSha.slice(0, 12) },
      ],
      irreversible: true,
      consequences: t('ui.githubPullRequests.theRemoteBranchWillBeMergedOn'),
      confirmLabel: t('ui.githubPullRequests.mergePr'),
      onConfirm: execute,
    });
  };

  const checkout = async (pr: PullRequestDto) => {
    if (!activeLocalPath) return;
    const branch = gitClient.getPullRequestBranchName(pr.number, pr.head);
    const remote = `${repositoryUrl.replace(/\/$/, '')}.git`;
    const fetched = await workflow.runGitCommand(
      gitClient.buildFetchPullRequestBranchArgs(pr.number, remote),
      t('ui.githubPullRequests.prBranchFetched'),
      undefined,
      { expectedRepoPath: activeLocalPath, skipDirtyGuard: true },
    );
    if (!fetched) return;
    const existing = await gitClient.runGitCommandForRepo(activeLocalPath, 'branch', '--list', branch);
    if (!existing.success) {
      setError(existing.error || t('ui.failures.branchCheck'));
      return;
    }
    const exists = String(existing.data || '')
      .split(/\r?\n/)
      .some((line) => line.trim().replace(/^\*\s+/, '') === branch);
    const args = exists ? gitClient.buildCheckoutExistingPullRequestBranchArgs(branch) : gitClient.buildCheckoutPullRequestBranchArgs(branch);
    const checkedOut = await workflow.runGitCommand(args, t('ui.githubPullRequests.checkedOutPrBranchBranch', { branch }), undefined, {
      expectedRepoPath: activeLocalPath,
    });
    if (!checkedOut) return;
    const [remoteArgs, mergeArgs] = gitClient.buildPullRequestUpstreamConfigArgs(branch, remote, pr.number);
    await gitClient.runGitCommandForRepo(activeLocalPath, remoteArgs[0], ...remoteArgs.slice(1));
    await gitClient.runGitCommandForRepo(activeLocalPath, mergeArgs[0], ...mergeArgs.slice(1));
  };

  return (
    <section className="github-detail-panel">
      <div className="github-detail-panel__toolbar">
        <div>
          <h2>{t('ui.githubPullRequests.pullRequests')}</h2>
          <p>
            {owner}/{repo}
          </p>
        </div>
        <button
          disabled={loading}
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: resourceKey('github', 'getPullRequests', [owner, repo, filter]), exact: true, refetchType: 'none' });
            setRefreshKey((value) => value + 1);
          }}
          aria-label={t('ui.githubPullRequests.refreshPullRequests')}
        >
          <RefreshCw size={15} />
        </button>
        <button className="github-workspace__primary" onClick={() => setShowCreate((value) => !value)}>
          {showCreate ? t('ui.common.close') : t('ui.githubPullRequests.createPr')}
        </button>
      </div>
      {showCreate && (
        <form className="github-detail-panel__form" onSubmit={(event) => void create(event)}>
          <label>
            {t('ui.githubPullRequests.title')}
            <input required value={title} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <div className="github-detail-panel__form-grid">
            <label>
              {t('ui.githubPullRequests.headBranch')}
              <select value={head} onChange={(event) => setHead(event.target.value)}>
                {sourceBranches.map((branch) => (
                  <option key={branch}>{branch}</option>
                ))}
              </select>
            </label>
            <label>
              {t('ui.githubPullRequests.baseBranch')}
              <select value={base} onChange={(event) => setBase(event.target.value)}>
                {baseBranches.map((branch) => (
                  <option key={branch}>{branch}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            {t('ui.common.description')}
            <textarea rows={4} value={body} onChange={(event) => setBody(event.target.value)} />
          </label>
          <button className="github-workspace__primary" disabled={submitting || !sourceBranches.length || !baseBranches.length}>
            {submitting ? t('ui.githubPullRequests.creating') : t('ui.githubPullRequests.createPullRequest')}
          </button>
        </form>
      )}
      <div className="github-detail-panel__filters">
        <select
          aria-label={t('ui.githubPullRequests.prStatus')}
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as typeof filter);
            setPage(1);
          }}
        >
          <option value="open">{t('ui.githubPullRequests.open')}</option>
          <option value="closed">{t('ui.githubPullRequests.closed')}</option>
          <option value="all">{t('ui.githubPullRequests.all')}</option>
        </select>
        <input
          aria-label={t('ui.githubPullRequests.searchPullRequests')}
          placeholder={t('ui.githubPullRequests.titleNumberBranch')}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && (
        <div className="github-workspace__error" role="alert">
          {localizeError(error, t)}
        </div>
      )}
      {!hasPrs && !error ? (
        <DataPlaceholder />
      ) : visible.length === 0 ? (
        <div className="github-workspace__empty">{t('ui.githubPullRequests.noMatchingPullRequests')}</div>
      ) : (
        <div className="github-detail-panel__list">
          {visible.map((pr) => (
            <article className="github-pr-row" key={pr.number}>
              <GitPullRequest size={18} />
              <div className="github-pr-row__body">
                <strong>{pr.title}</strong>
                <span>
                  #{pr.number} · {pr.user} · {pr.head} → {pr.base}
                  {pr.draft ? t('ui.githubPullRequests.draft2') : ''}
                </span>
                <span className="github-pr-row__ci">{ci[pr.number] || t('ui.githubPullRequests.loadingCi')}</span>
              </div>
              <div className="github-pr-row__actions">
                <button
                  title={t('ui.githubPullRequests.openOnGitHub')}
                  aria-label={t('ui.githubPullRequests.openPrNumber', { number: pr.number })}
                  onClick={() => void openExternalUrl(pr.htmlUrl)}
                >
                  <ArrowUpRight size={15} />
                </button>
                {pr.state === 'open' && (
                  <>
                    <button
                      disabled={!activeLocalPath}
                      title={activeLocalPath ? t('ui.githubPullRequests.checkOutLocally') : t('ui.githubPullRequests.activateMatchingLocalClone')}
                      onClick={() => void checkout(pr)}
                    >
                      {t('ui.githubPullRequests.checkout')}
                    </button>
                    <button onClick={() => merge(pr)}>
                      <GitMerge size={14} /> {t('ui.githubPullRequests.merge')}
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <div className="github-detail-panel__pagination">
        <span>{t('ui.githubPullRequests.pullRequests2', { count: filtered.length, value: filtered.length.toLocaleString(locale) })}</span>
        <div>
          <button aria-label={t('ui.common.previousPage')} disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            ←
          </button>
          <span>{t('ui.githubPullRequests.pageOfPages', { page: Math.min(page, pages).toLocaleString(locale), pages: pages.toLocaleString(locale) })}</span>
          <button aria-label={t('ui.common.nextPage')} disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>
            →
          </button>
        </div>
      </div>
    </section>
  );
};
