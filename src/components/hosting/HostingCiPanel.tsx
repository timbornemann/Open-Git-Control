import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { Loader2, Play, RefreshCw, Workflow } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { hostingClient } from '@/services/hostingClient';
import { useGitStore } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type {
  HostedRepository,
  HostingArtifact,
  HostingCapabilities,
  HostingJob,
  HostingLog,
  HostingPage,
  HostingRun,
  HostingStatus,
} from '@/types/hostingDtos';
import { hostedRepositoryKey, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingCiRunList, HostingCiBuildStatus, isHostingRunActive } from './HostingCiRunList';
import { HostingCiRunDetails } from './HostingCiRunDetails';
import { HostingCiStartRun } from './HostingCiStartRun';
import { updateRunPage, visibleRunPages, type RunHistory, type RunPage } from './hostingCiPages';
import './hosting-ci.css';

// eslint-disable-next-line no-control-regex -- strip terminal ANSI escapes before rendering text logs.
const cleanLog = (text: string) => text.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '');
const needsPolling = (page: RunPage) => page.items.some((run) => isHostingRunActive(run) && !page.missing?.has(run.id));

export function HostingCiPanel({
  repository,
  capabilities,
  repoPath = null,
}: {
  repository: HostedRepository;
  capabilities: HostingCapabilities;
  repoPath?: string | null;
}) {
  const { t, locale } = useI18n();
  const onToast = useGitStore((state) => state.onToast);
  const revision = useHostingState((state) => state.revision);
  const filterId = useId();
  const startId = useId();
  const [branch, setBranch] = useState(repository.defaultBranch);
  const [startOpen, setStartOpen] = useState(false);
  const scope = `${hostedRepositoryKey(repository)}/${branch}/${capabilities.runs}`;
  const task = useHostingTask(scope);
  const { run: runTask } = task;
  const [history, setHistory] = useState<RunHistory>({ pages: [], nextCursor: null });
  const visiblePages = useMemo(() => visibleRunPages(history.pages), [history.pages]);
  const runs = useMemo(() => visiblePages.flatMap((page) => page.items), [visiblePages]);
  const { nextCursor } = history;
  const loadedCursors = useRef<(string | null)[]>([]);
  const latestPageRequest = useRef(new Map<string | null, symbol>());
  const [run, setRun] = useState<HostingRun | null>(null);
  const detailTask = useHostingTask(`${hostedRepositoryKey(repository)}/${run?.id ?? ''}`);
  const { run: runDetail, setError: setDetailError } = detailTask;
  const [jobs, setJobs] = useState<HostingPage<HostingJob>>({ items: [], nextCursor: null });
  const [artifacts, setArtifacts] = useState<HostingPage<HostingArtifact>>({ items: [], nextCursor: null });
  const [log, setLog] = useState<HostingLog | null>(null);
  const [logJob, setLogJob] = useState<string | undefined>();
  const [status, setStatus] = useState<HostingStatus | null>(null);
  const loadPages = useCallback(
    (cursors: (string | null)[], append = false) => {
      const request = Symbol();
      for (const cursor of cursors) latestPageRequest.current.set(cursor, request);
      return runTask(
        () =>
          Promise.allSettled(
            cursors.map((cursor) => hostingClient.request('runs', { repository: repository.ref, branch: branch || undefined, ...(cursor && { cursor }) })),
          ),
        (results) => {
          // A later page may arrive first, but page boundaries always move from the head towards the tail.
          const current = results
            .map((result, index) => ({ result, cursor: cursors[index] }))
            .filter(({ cursor }) => latestPageRequest.current.get(cursor) === request);
          for (const { cursor } of current) latestPageRequest.current.delete(cursor);
          setHistory((previous) =>
            current.reduce(
              (state, { cursor, result }) => (result.status === 'fulfilled' ? updateRunPage(state, cursor, result.value, append) : state),
              previous,
            ),
          );
          for (const { result } of current) if (result.status === 'rejected') throw result.reason;
        },
      );
    },
    [repository, branch, runTask],
  );
  useEffect(() => {
    loadedCursors.current = visiblePages.filter((page) => !page.retained).map((page) => page.cursor);
    setRun((selected) => {
      if (!selected) return selected;
      const updated = runs.find((item) => item.id === selected.id);
      if (!updated) return null;
      return updated.status !== selected.status || updated.conclusion !== selected.conclusion ? updated : selected;
    });
  }, [visiblePages, runs]);
  useEffect(() => {
    setRun(null);
    loadedCursors.current = [];
    latestPageRequest.current.clear();
    setHistory({ pages: [], nextCursor: null });
    setStatus(null);
  }, [scope]);
  const refreshCi = useCallback(() => {
    useHostingState.getState().refresh();
    setRun((selected) => (selected ? { ...selected } : null));
  }, []);
  useEffect(() => {
    if (capabilities.runs) {
      void loadPages(loadedCursors.current.length ? loadedCursors.current : [null]);
    } else void runTask(() => hostingClient.request('status', { repository: repository.ref, ref: branch || repository.defaultBranch }), setStatus);
  }, [repository, branch, revision, capabilities.runs, loadPages, runTask]);
  useEffect(() => {
    if (task.busy || !visiblePages.some(needsPolling)) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadPages(visiblePages.filter((page) => page.cursor === null || needsPolling(page)).map((page) => page.cursor));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [visiblePages, loadPages, task.busy]);
  useEffect(() => {
    let active = true;
    setJobs({ items: [], nextCursor: null });
    setArtifacts({ items: [], nextCursor: null });
    setLog(null);
    if (!run) return;
    void runDetail(async () => {
      const results = await Promise.allSettled([
        capabilities.jobs || capabilities.steps
          ? hostingClient.request('jobs', { repository: repository.ref, runId: run.id })
          : Promise.resolve({ items: [], nextCursor: null } as HostingPage<HostingJob>),
        capabilities.artifacts
          ? hostingClient.request('artifacts', { repository: repository.ref, runId: run.id })
          : Promise.resolve({ items: [], nextCursor: null } as HostingPage<HostingArtifact>),
      ]);
      if (!active) return;
      if (results[0].status === 'fulfilled') setJobs(results[0].value);
      else setDetailError(String(results[0].reason));
      if (results[1].status === 'fulfilled') setArtifacts(results[1].value);
      else setDetailError(String(results[1].reason));
    });
    return () => {
      active = false;
    };
  }, [run, repository, capabilities.jobs, capabilities.steps, capabilities.artifacts, runDetail, setDetailError]);
  const loadLog = (jobId?: string, cursor?: string) => {
    if (run)
      void detailTask.run(
        () => hostingClient.request('logs', { repository: repository.ref, runId: run.id, jobId, cursor }),
        (next) => {
          setLogJob(jobId);
          setLog({ ...next, text: cleanLog(cursor ? `${log?.text ?? ''}\n${next.text}` : next.text).slice(-1000000) });
        },
      );
  };
  const changeRun = (operation: 'cancelRun' | 'retryRun') => {
    if (run) void task.run(() => hostingClient.request(operation, { repository: repository.ref, runId: run.id }), refreshCi);
  };
  return (
    <div className="hosting-ci">
      <header className="hosting-ci-toolbar">
        <div className="hosting-ci-toolbar__title">
          <Workflow size={17} aria-hidden="true" />
          <h2>{capabilities.runs ? t('ui.hostingCiPanel.runHistory') : t('ui.hostingCiPanel.buildStatus')}</h2>
          {runs.length > 0 && <span title={t('ui.hostingCiPanel.loadedRuns')}>{runs.length.toLocaleString(locale)}</span>}
        </div>
        <div className="hosting-ci-toolbar__actions">
          <Button icon={<RefreshCw size={14} />} disabled={task.busy} onClick={refreshCi}>
            {t('ui.common.refresh')}
          </Button>
          {capabilities.dispatch && (
            <Button
              variant="primary"
              icon={<Play size={14} />}
              aria-expanded={startOpen}
              aria-controls={startOpen ? startId : undefined}
              disabled={startOpen}
              onClick={() => setStartOpen(true)}
            >
              {t('ui.hostingCiPanel.startANewRun')}
            </Button>
          )}
        </div>
      </header>
      {capabilities.dispatch && startOpen && (
        <HostingCiStartRun
          key={hostedRepositoryKey(repository)}
          id={startId}
          repository={repository}
          repoPath={repoPath}
          defaultRef={branch || repository.defaultBranch}
          onClose={() => setStartOpen(false)}
          onStarted={() => {
            onToast(t('ui.hostingCiPanel.runStarted'), false);
            setStartOpen(false);
            refreshCi();
          }}
        />
      )}
      <div className="hosting-ci-filter">
        <label htmlFor={filterId}>{t('ui.hostingCiPanel.branchRef')}</label>
        <TextField id={filterId} value={branch} onChange={(event) => setBranch(event.target.value)} placeholder={t('ui.hostingCiPanel.allBranches')} />
        {task.busy && <Loader2 size={14} className="spin" aria-label={t('ui.common.loading')} />}
      </div>
      {!capabilities.runs && <HostingCiBuildStatus status={status} busy={task.busy} error={task.error} />}
      {runs.length > 0 && <HostingCiRunList runs={runs} selected={run?.id} onSelect={setRun} />}
      {capabilities.runs && !runs.length && !task.busy && !task.error && (
        <div className="hosting-empty hosting-ci-empty">
          <Workflow size={28} aria-hidden="true" />
          <h3>{t('ui.hostingCiPanel.noRunsForThisRef')}</h3>
          <p>{t('ui.hostingCiPanel.chooseAnotherBranchOrStartANew')}</p>
        </div>
      )}
      {task.busy && !runs.length && (
        <p className="hosting-ci-loading" role="status">
          <Loader2 size={15} className="spin" aria-hidden="true" />
          {t('ui.hostingCiPanel.loadingRuns')}
        </p>
      )}
      {nextCursor && (
        <div className="hosting-ci-pagination">
          <Button disabled={task.busy} onClick={() => void loadPages([nextCursor], true)}>
            {t('ui.hostingCiPanel.loadMore')}
          </Button>
        </div>
      )}
      {run && (
        <HostingCiRunDetails
          run={run}
          capabilities={capabilities}
          jobs={jobs}
          artifacts={artifacts}
          log={log}
          logName={jobs.items.find((job) => job.id === logJob)?.name ?? run.name}
          busy={detailTask.busy}
          actionBusy={task.busy}
          error={detailTask.error}
          onCancel={() => changeRun('cancelRun')}
          onRetry={() => changeRun('retryRun')}
          onLog={loadLog}
          onMoreLog={() => loadLog(logJob, log?.nextCursor ?? undefined)}
          onMoreJobs={() =>
            void detailTask.run(
              () => hostingClient.request('jobs', { repository: repository.ref, runId: run.id, cursor: jobs.nextCursor! }),
              (next) => setJobs((previous) => ({ ...next, items: [...previous.items, ...next.items] })),
            )
          }
          onMoreArtifacts={() =>
            void detailTask.run(
              () => hostingClient.request('artifacts', { repository: repository.ref, runId: run.id, cursor: artifacts.nextCursor! }),
              (next) => setArtifacts((previous) => ({ ...next, items: [...previous.items, ...next.items] })),
            )
          }
          onDownload={(artifactId) =>
            void detailTask.run(
              () => hostingClient.request('downloadArtifact', { repository: repository.ref, runId: run.id, artifactId }),
              (saved) => {
                if (saved) onToast(t('ui.hostingCiPanel.artifactSavedPath', { path: saved.path }), false);
              },
            )
          }
          onManualJob={(jobId) =>
            void task.run(
              () => hostingClient.request('dispatch', { repository: repository.ref, workflow: `job:${jobId}`, ref: run.branch }),
              () => {
                onToast(t('ui.hostingCiPanel.manualJobStarted'), false);
                refreshCi();
              },
            )
          }
        />
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
    </div>
  );
}
