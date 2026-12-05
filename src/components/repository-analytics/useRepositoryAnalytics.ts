import { useCallback, useEffect, useRef, useState } from 'react';
import { gitClient } from '@/services/gitClient';
import { cancellableRead } from '@/data/ipcRead';
import { useOptionalNotifications } from '@/contexts/NotificationContext';
import { useI18n } from '@/i18n';
import { analyticsFilterKey, coversAnalyticsSections, type AnalyticsFilters, type AnalyticsProgress } from '@/shared/ipc/repositoryAnalytics';
import type { NotificationMessage } from '@/types/notifications';
import { analyticsContextKey, readSavedAnalyticsSnapshot, rememberAnalyticsSnapshot, reportContent, useAnalyticsWorkspace } from './analyticsWorkspaceState';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { isGitCancellation } from '@/utils/gitCancellation';

export function useRepositoryAnalytics(repoPath: string, filters: AnalyticsFilters, refreshTrigger: number, busy: boolean) {
  const filterKey = analyticsFilterKey(filters);
  const contextKey = analyticsContextKey(repoPath, filters);
  const snapshot = useAnalyticsWorkspace((state) => state.snapshots[contextKey] ?? null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [progress, setProgress] = useState<AnalyticsProgress | null>(null);
  const [failure, setFailure] = useState<{ contextKey: string; message: string } | null>(null);
  const error = failure?.contextKey === contextKey ? failure.message : '';
  const refreshRef = useRef(refresh);
  const cancelRef = useRef<() => void>(() => {});
  const cancel = useCallback(() => cancelRef.current(), []);
  const reload = useCallback(() => {
    setPaused(false);
    setRefresh((value) => value + 1);
  }, []);
  const notifications = useOptionalNotifications();
  const { t, locale } = useI18n();
  useEffect(() => {
    const controller = new AbortController();
    let active = true,
      completed = false,
      requestId = '';
    let notificationId: number | undefined, retryTimer: ReturnType<typeof setTimeout> | undefined;
    let baseline = useAnalyticsWorkspace.getState().snapshots[contextKey] ?? null;
    let notifyProgress = refresh !== refreshRef.current;
    let cacheLoaded = false;
    let latestProgress: AnalyticsProgress | undefined;
    const parsedFilters = JSON.parse(filterKey) as AnalyticsFilters;
    const title = t('ui.useRepositoryAnalytics.statisticsAnalytics');
    const publish = (message: Omit<NotificationMessage, 'isError'> & { isError?: boolean }) => {
      if (notificationId === undefined) notificationId = notifications?.publish({ title, isError: false, ...message });
      else notifications?.update(notificationId, { title, isError: false, ...message });
    };
    const cancel = () => {
      completed = true;
      controller.abort();
      setPaused(true);
      setRunning(false);
      publish({
        kind: 'info',
        msg: t('ui.useRepositoryAnalytics.analysisCancelledSavedResultsRemainAvailable'),
        autoHideMs: 3000,
      });
    };
    cancelRef.current = cancel;
    const notify = (event: AnalyticsProgress) => {
      // Aggregation and blame also emit progress when every record comes from the cache.
      const newRecords = (event.phase === 'history' || (event.phase === 'project' && !event.snapshot)) && event.total > 0;
      if (newRecords || (event.snapshot && (baseline ? event.snapshot.id !== baseline.id : cacheLoaded))) notifyProgress = true;
      if (!notifyProgress) return;
      const phase = {
        history: t('ui.useRepositoryAnalytics.readingHistory'),
        project: t('ui.useRepositoryAnalytics.analyzingProjectTree'),
        blame: t('ui.useRepositoryAnalytics.attributingLastChangedLines'),
        aggregation: t('ui.useRepositoryAnalytics.aggregatingResults'),
      }[event.phase];
      publish({
        kind: 'progress',
        msg: phase,
        progress: {
          value: event.total > 0 ? (event.completed / event.total) * 100 : null,
          label:
            event.total > 0 ? `${event.completed.toLocaleString(locale)} / ${event.total.toLocaleString(locale)}` : t('ui.useRepositoryAnalytics.noNewRecords'),
        },
        autoHideMs: null,
        actions: [{ label: t('ui.common.cancel'), onClick: cancel }],
      });
    };
    setFailure(null);
    setProgress(null);
    const cacheRead = readSavedAnalyticsSnapshot(repoPath, parsedFilters)
      .then((saved) => {
        if (active && saved && (!baseline || !coversAnalyticsSections(baseline, saved))) baseline = saved;
      })
      .catch(() => {
        // A cache miss must not clear an already displayed report.
      })
      .then(() => {
        cacheLoaded = true;
        if (active && !completed && !controller.signal.aborted && latestProgress) notify(latestProgress);
      });
    if (paused || busy) {
      setRunning(false);
      return () => {
        active = false;
        controller.abort();
      };
    }
    refreshRef.current = refresh;
    setRunning(true);
    if (notifyProgress)
      publish({
        kind: 'progress',
        msg: t('ui.useRepositoryAnalytics.preparingLocalAnalysis'),
        autoHideMs: null,
        actions: [{ label: t('ui.common.cancel'), onClick: cancel }],
      });
    const dispose = gitClient.onRepositoryAnalyticsProgress((event) => {
      if (!active || controller.signal.aborted || normalizeRepoPathKey(event.repoPath) !== normalizeRepoPathKey(repoPath) || event.requestId !== requestId)
        return;
      latestProgress = event;
      setProgress(event);
      if (event.snapshot && analyticsContextKey(event.snapshot.repoPath, event.snapshot.filters) === contextKey)
        rememberAnalyticsSnapshot(event.snapshot, 'progress');
      notify(event);
    });
    const run = async () => {
      try {
        const result = await cancellableRead(controller.signal, 'speculative', (readRequest) => {
          requestId = readRequest?.requestId ?? `analytics-${crypto.randomUUID()}`;
          return gitClient.refreshRepositoryAnalytics({ repoPath, filters: parsedFilters, readRequest: readRequest ?? { requestId, priority: 'speculative' } });
        });
        if (!active || controller.signal.aborted) return;
        if (!result.success || !result.data) throw new Error(result.error ?? t('ui.useRepositoryAnalytics.theAnalysisCouldNotBeCompleted'));
        completed = true;
        // A freshly hydrated main report makes saved detail reads retryable even if its totals are unchanged.
        if (analyticsContextKey(result.data.repoPath, result.data.filters) === contextKey) rememberAnalyticsSnapshot(result.data);
        setRunning(false);
        // A fast cached calculation can finish before its saved baseline reaches the renderer.
        if (!notifyProgress && !baseline) await cacheRead;
        if (!active || controller.signal.aborted) return;
        if (notifyProgress || !baseline || reportContent(baseline) !== reportContent(result.data))
          publish({ kind: result.data.complete ? 'success' : 'info', msg: t('ui.useRepositoryAnalytics.localAnalysisUpdated'), autoHideMs: 3000 });
      } catch (failure) {
        if (!active || controller.signal.aborted) return;
        const message = failure instanceof Error ? failure.message : String(failure);
        if (isGitCancellation(failure)) {
          if (notifyProgress)
            publish({
              kind: 'progress',
              msg: t('ui.useRepositoryAnalytics.analysisIsWaitingForInteractiveGitOperations'),
              autoHideMs: null,
              actions: [{ label: t('ui.common.cancel'), onClick: cancel }],
            });
          retryTimer = setTimeout(() => void run(), 1500);
          return;
        }
        completed = true;
        setFailure({ contextKey, message });
        setRunning(false);
        publish({
          kind: 'error',
          isError: true,
          msg: t('ui.useRepositoryAnalytics.theLocalAnalysisCouldNotBeCompleted'),
          technicalDetails: message,
          autoHideMs: null,
          actions: [
            {
              label: t('ui.common.retry'),
              onClick: () => {
                setPaused(false);
                setRefresh((value) => value + 1);
              },
            },
          ],
        });
      }
    };
    void run();
    return () => {
      active = false;
      controller.abort();
      dispose();
      clearTimeout(retryTimer);
      if (!completed && notificationId !== undefined) notifications?.dismiss(notificationId);
    };
  }, [repoPath, filterKey, contextKey, refreshTrigger, busy, paused, refresh, notifications, t, locale]);
  return {
    snapshot,
    running,
    paused,
    progress,
    error,
    cancel,
    reload,
  };
}
