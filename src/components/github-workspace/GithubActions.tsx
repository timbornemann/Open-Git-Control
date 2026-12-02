import { hostingResultLabel, workflowEventLabel } from '../hosting/hostingLabels';
import { DataPlaceholder } from '@/components/common/DataPlaceholder';
import { queryClient } from '@/data/queryClient';
import { resourceKey } from '@/data/clientCache';
import { useResourceState } from '@/data/resourceHooks';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Ban, ChevronDown, ChevronRight, RefreshCw, RotateCcw, Workflow } from 'lucide-react';
import { useI18n } from '@/i18n';
import { localizeError } from '@/shared/utilityMessages';
import { useUIContext } from '@/contexts/AppStateContext';
import { githubClient } from '@/legacy/github/githubClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import type { GithubWorkflowJobDto, GithubWorkflowRunDto } from '@/types/githubDtos';

type Props = { owner: string; repo: string };
const POLL_INTERVAL_MS = 45_000;

export const GithubActions: React.FC<Props> = ({ owner, repo }) => {
  const { t, locale } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const ui = useUIContext();
  const [branches, setBranches] = useResourceState<string[]>('github', 'getBranches', [owner, repo], []);
  const [branch, setBranch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [runPage, setRunPage, hasRunPage] = useResourceState<{ runs: GithubWorkflowRunDto[]; hasMore: boolean; totalCount: number } | null>(
    'github',
    'getWorkflowRunsPage',
    [{ owner, repo, branch: branch || undefined, status: status || undefined, page, perPage: 20 }],
    null,
  );
  const runs = runPage?.runs || [];
  const hasMore = runPage?.hasMore || false;
  const totalCount = runPage?.totalCount || 0;
  const [selectedRun, setSelectedRun] = useState<GithubWorkflowRunDto | null>(null);
  const [jobsPage, setJobsPage] = useState(1);
  const [jobResult, setJobResult] = useResourceState<{ jobs: GithubWorkflowJobDto[]; hasMore: boolean } | null>(
    'github',
    'getWorkflowJobsPage',
    [{ owner, repo, runId: selectedRun?.id, page: jobsPage, perPage: 50 }],
    null,
  );
  const jobs = jobResult?.jobs || [];
  const jobsHasMore = jobResult?.hasMore || false;
  const [loading, setLoading] = useState(false);
  const [jobsLoading, setJobsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | Error | null>(null);
  const inFlight = useRef(false);
  const requestId = useRef(0);
  const nextAllowedAt = useRef(0);
  const retryDelay = useRef(POLL_INTERVAL_MS);

  const loadRuns = useCallback(
    async (manual = false, force = false) => {
      if ((!manual && (inFlight.current || Date.now() < nextAllowedAt.current)) || document.visibilityState !== 'visible') return;
      const currentRequest = ++requestId.current;
      inFlight.current = true;
      if (manual) {
        nextAllowedAt.current = 0;
        retryDelay.current = POLL_INTERVAL_MS;
      }
      if (force)
        await queryClient.invalidateQueries({
          queryKey: resourceKey('github', 'getWorkflowRunsPage', [
            { owner, repo, branch: branch || undefined, status: status || undefined, page, perPage: 20 },
          ]),
          exact: true,
          refetchType: 'none',
        });
      setLoading(true);
      setError(null);
      try {
        const result = await githubClient.getWorkflowRunsPage({ owner, repo, branch: branch || undefined, status: status || undefined, page, perPage: 20 });
        if (currentRequest !== requestId.current) return;
        if (!result.success) throw new Error(result.error || t('ui.failures.actionsRead'));
        setRunPage(result.data);
        setSelectedRun((current) => (current ? result.data.runs.find((run) => run.id === current.id) || null : null));
        retryDelay.current = POLL_INTERVAL_MS;
        nextAllowedAt.current = Date.now() + POLL_INTERVAL_MS;
      } catch (caught) {
        if (currentRequest !== requestId.current) return;
        const message = caught instanceof Error ? caught.message : String(caught);
        setError(message);
        retryDelay.current = Math.min(retryDelay.current * 2, 5 * 60_000);
        nextAllowedAt.current = Date.now() + retryDelay.current;
      } finally {
        if (currentRequest === requestId.current) {
          inFlight.current = false;
          setLoading(false);
        }
      }
    },
    [owner, repo, branch, status, page, t, setRunPage],
  );

  useEffect(() => {
    void loadRuns(true);
  }, [loadRuns]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadRuns();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadRuns();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadRuns]);
  useEffect(() => {
    let active = true;
    void githubClient
      .getBranches(owner, repo)
      .then((result) => {
        if (active && result.success) setBranches(result.data);
      })
      .catch((failure) => {
        if (active) setActionError(failure instanceof Error ? failure : String(failure));
      });
    return () => {
      active = false;
    };
  }, [owner, repo, setBranches]);
  useEffect(() => {
    if (!selectedRun) return;
    let active = true;
    setJobsLoading(true);
    void githubClient
      .getWorkflowJobsPage({ owner, repo, runId: selectedRun.id, page: jobsPage, perPage: 50 })
      .then((result) => {
        if (!active) return;
        if (!result.success) throw new Error(result.error || t('ui.failures.jobsRead'));
        setJobResult(result.data);
      })
      .catch((caught) => {
        if (active) setActionError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        if (active) setJobsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [owner, repo, selectedRun, jobsPage, setJobResult, t]);

  const controlRun = async (run: GithubWorkflowRunDto, action: 'rerun' | 'cancel') => {
    setActionError(null);
    const result = action === 'rerun' ? await githubClient.rerunFailedJobs(owner, repo, run.id) : await githubClient.cancelWorkflowRun(owner, repo, run.id);
    if (!result.success) {
      setActionError(result.error || t('ui.githubActions.actionFailedCheckActionsWritePermission'));
      return;
    }
    void loadRuns(true);
  };

  const confirmCancel = (run: GithubWorkflowRunDto) => {
    ui.setConfirmDialog({
      variant: 'danger',
      title: t('ui.githubActions.cancelWorkflowRun'),
      message: t('ui.githubActions.theRunningActionsRunIdWillBe', { id: run.id }),
      contextItems: [
        { label: t('ui.githubActions.workflow'), value: run.workflowName },
        { label: t('ui.githubActions.branch'), value: run.branch },
      ],
      irreversible: true,
      consequences: t('ui.githubActions.runningJobsWillBeStopped'),
      confirmLabel: t('ui.githubActions.cancelRun'),
      onConfirm: () => controlRun(run, 'cancel'),
    });
  };

  return (
    <section className="github-detail-panel">
      <div className="github-detail-panel__toolbar">
        <div>
          <h2>GitHub Actions</h2>
          <p>{t('ui.githubActions.workflowRunsAcrossAllBranches')}</p>
        </div>
        <button onClick={() => void loadRuns(true, true)} aria-label={t('ui.githubActions.refreshActions')}>
          <RefreshCw size={15} />
        </button>
      </div>
      <div className="github-detail-panel__filters">
        <select
          aria-label={t('ui.githubActions.filterBranch')}
          value={branch}
          onChange={(event) => {
            setBranch(event.target.value);
            setPage(1);
            setSelectedRun(null);
          }}
        >
          <option value="">{t('ui.githubActions.allBranches')}</option>
          {branches.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          aria-label={t('ui.githubActions.filterStatus')}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
            setSelectedRun(null);
          }}
        >
          <option value="">{t('ui.githubActions.allStatuses')}</option>
          <option value="queued">{t('ui.githubActions.queued')}</option>
          <option value="in_progress">{t('ui.githubActions.inProgress')}</option>
          <option value="completed">{t('ui.githubActions.completed')}</option>
          <option value="success">{t('ui.githubActions.success')}</option>
          <option value="failure">{t('ui.githubActions.failure')}</option>
          <option value="cancelled">{t('ui.githubActions.cancelled')}</option>
        </select>
      </div>
      {error && (
        <div className="github-workspace__error" role="alert">
          {error} · {t('ui.githubActions.automaticRefreshBacksOffAfterErrors')}
        </div>
      )}
      {actionError && (
        <div className="github-workspace__error" role="alert">
          {localizeError(actionError, t)}
        </div>
      )}
      {!hasRunPage && !error ? (
        <DataPlaceholder />
      ) : runs.length === 0 ? (
        <div className="github-workspace__empty">{t('ui.githubActions.noMatchingRunsFound')}</div>
      ) : (
        <div className="github-detail-panel__list">
          {runs.map((run) => (
            <article className="github-run-row" key={run.id}>
              <button
                className="github-run-row__select"
                onClick={() => {
                  setSelectedRun(selectedRun?.id === run.id ? null : run);
                  setJobsPage(1);
                }}
                aria-expanded={selectedRun?.id === run.id}
              >
                {selectedRun?.id === run.id ? <ChevronDown size={17} /> : <ChevronRight size={17} />}
                <Workflow size={17} />
                <span>
                  <strong>{run.workflowName}</strong>
                  <small>
                    {t('ui.githubActions.runMetadata', {
                      branch: run.branch || t('utils.display.noValue'),
                      event: workflowEventLabel(run.event, t),
                      date: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(run.createdAt)),
                    })}
                  </small>
                </span>
              </button>
              <span className={`github-run-row__status github-run-row__status--${run.conclusion || run.status}`}>
                {hostingResultLabel(run.conclusion || run.status, t)}
              </span>
              <div className="github-pr-row__actions">
                <button
                  aria-label={t('ui.githubActions.openOnGitHub')}
                  title={t('ui.githubActions.logsOnGitHub')}
                  onClick={() => void openExternalUrl(run.htmlUrl)}
                >
                  <ArrowUpRight size={15} />
                </button>
                {run.conclusion === 'failure' && (
                  <button title={t('ui.githubActions.rerunFailedJobs')} onClick={() => void controlRun(run, 'rerun')}>
                    <RotateCcw size={14} />
                  </button>
                )}
                {run.status !== 'completed' && (
                  <button title={t('ui.githubActions.cancelRun')} onClick={() => confirmCancel(run)}>
                    <Ban size={14} />
                  </button>
                )}
              </div>
              {selectedRun?.id === run.id && (
                <div className="github-run-row__jobs">
                  {jobsLoading && !jobResult
                    ? t('ui.githubActions.loadingJobs')
                    : jobs.length === 0
                      ? t('ui.githubActions.noJobsAvailable')
                      : jobs.map((job) => (
                          <div className="github-job" key={job.id}>
                            <div className="github-job__head">
                              <strong>{job.name}</strong>
                              <span>{hostingResultLabel(job.conclusion || job.status, t)}</span>
                              <button onClick={() => void openExternalUrl(job.htmlUrl || run.htmlUrl)}>
                                <ArrowUpRight size={14} /> {t('ui.githubActions.logsOnGitHub')}
                              </button>
                            </div>
                            <ol>
                              {job.steps.map((step) => (
                                <li key={step.number}>
                                  <span>{step.name}</span>
                                  <span>{hostingResultLabel(step.conclusion || step.status, t)}</span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        ))}
                  {(jobsPage > 1 || jobsHasMore) && (
                    <div className="github-detail-panel__pagination">
                      <button aria-label={t('ui.common.previousPage')} disabled={jobsPage <= 1} onClick={() => setJobsPage((value) => value - 1)}>
                        ←
                      </button>
                      <span>{t('ui.githubActions.jobsPage', { page: jobsPage.toLocaleString(locale) })}</span>
                      <button aria-label={t('ui.common.nextPage')} disabled={!jobsHasMore} onClick={() => setJobsPage((value) => value + 1)}>
                        →
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <div className="github-detail-panel__pagination">
        <span>
          {t('ui.githubActions.runs', { count: totalCount, value: totalCount.toLocaleString(locale) })}
          {loading ? ' · …' : ''}
        </span>
        <div>
          <button aria-label={t('ui.common.previousPage')} disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            ←
          </button>
          <span>{page.toLocaleString(locale)}</span>
          <button aria-label={t('ui.common.nextPage')} disabled={!hasMore} onClick={() => setPage((value) => value + 1)}>
            →
          </button>
        </div>
      </div>
    </section>
  );
};
