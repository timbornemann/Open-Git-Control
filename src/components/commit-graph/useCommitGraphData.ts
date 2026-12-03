import { useI18n } from '@/i18n';
import type { GitDiagnostic } from '@/shared/git/gitDiagnostic';
import { formatGitFailureMessage } from '@/utils/gitFailure';
import { errorMessage, isGitOperationAborted, requestDeferredFrame, cancelDeferredFrame, cancelDeferredRetry } from './commitGraphRequestUtils';
import { useCachedResult } from '@/data/resourceHooks';
import type { BranchHeadProblem } from '@/shared/ipc/branchRecovery';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { historyRevision, subscribeHistoryRevision } from '@/data/historyRevision';
import { gitHistoryVersion, subscribeGitHistoryRefresh } from '@/data/gitHistoryRefresh';
import type { GraphLayout } from '@/utils/graphLayout';
import { isRepoUnavailableError, parseGitLog, type GitStatusDetailed } from '@/utils/gitParsing';
import { gitClient } from '@/services/gitClient';
import { useCommitGraphStats } from './useCommitGraphStats';
import { mergeQuickRefreshCommits } from './mergeQuickRefreshCommits';
import { reconcileCommitRefs } from './reconcileCommitRefs';
import {
  applyCachedStats,
  getGraphCacheEntry,
  getGraphCacheKey,
  graphQueryKey,
  LOG_MAX_LIMIT,
  LOG_PAGE_SIZE,
  mergeUniqueCommits,
  QUICK_REFRESH_LIMIT,
  storeGraphCache,
} from './commitGraphDataCache';
import { useGraphLayoutEngine } from './useGraphLayoutEngine';
import { useCommitGraphAutoLoad } from './useCommitGraphAutoLoad';
import { useCommitGraphWorkingTreeStatus } from './useCommitGraphWorkingTreeStatus';

type RefreshMode = 'reset' | 'append' | 'sync' | 'quick';

type Params = {
  repoPath: string | null;
  showSecondaryHistory: boolean;
  refreshTrigger?: number;
  commitRefreshTrigger?: number;
  logContainerRef: RefObject<HTMLDivElement>;
  onRepoCleared?: () => void;
  externalWorkingTreeStatus?: GitStatusDetailed | null;
  onRefreshWorkingTree?: () => Promise<void>;
};

export const useCommitGraphData = ({
  repoPath,
  showSecondaryHistory,
  refreshTrigger,
  commitRefreshTrigger,
  logContainerRef,
  onRepoCleared,
  externalWorkingTreeStatus,
  onRefreshWorkingTree,
}: Params) => {
  const graphScopeKey = getGraphCacheKey(repoPath || '', showSecondaryHistory);
  const revision = useSyncExternalStore(subscribeHistoryRevision, () => historyRevision(repoPath || ''));
  const historyVersion = useSyncExternalStore(subscribeGitHistoryRefresh, () => gitHistoryVersion(repoPath || ''));
  const lastHistoryVersionRef = useRef(historyVersion);
  const lastCommitHistoryVersionRef = useRef(historyVersion);
  const lastRevisionRef = useRef(revision);
  useCachedResult(graphQueryKey(graphScopeKey));
  const { t } = useI18n();
  const cachedAtMount = repoPath ? getGraphCacheEntry(repoPath, showSecondaryHistory) : undefined;
  const [layout, setLayout] = useState<GraphLayout | null>(() => cachedAtMount?.layout || null);
  const [commitCount, setCommitCount] = useState(() => cachedAtMount?.commits.length || 0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<{ message: string; gitError?: GitDiagnostic } | null>(null);
  const [headProblem, setHeadProblem] = useState<BranchHeadProblem | null>(null);
  const [hasMoreCommits, setHasMoreCommits] = useState(cachedAtMount?.hasMore ?? true);
  // A restored/worker layout can arrive while the live request is still pending.
  // Once it is usable, no request's loading flag may hide it.
  const isInitialLoading = loading && !layout;

  const commitCountRef = useRef(0);
  const layoutRef = useRef<GraphLayout | null>(cachedAtMount?.layout || null);
  const onRepoClearedRef = useRef(onRepoCleared);
  const pendingScrollTopRef = useRef<number | null>(null);
  const pendingScrollHeightRef = useRef<number | null>(null);
  const pendingScrollModeRef = useRef<RefreshMode | null>(null);
  const appendInFlightRef = useRef(false);
  const pendingRefreshAfterAppendRef = useRef<RefreshMode | null>(null);
  const lastRepoPathRef = useRef<string | null>(null);
  const lastSecondaryHistoryRef = useRef(showSecondaryHistory);
  const layoutBelongsToRepository =
    lastRepoPathRef.current === repoPath && lastSecondaryHistoryRef.current === showSecondaryHistory && lastRevisionRef.current === revision;
  const lastCommitRefreshTriggerRef = useRef(commitRefreshTrigger);
  const forceScrollToTopOnNextResetRef = useRef(false);
  const requestGenerationRef = useRef(0);
  const abortRetryTimeoutRef = useRef<number | null>(null);
  const scrollRestoreFrameRef = useRef<number | null>(null);
  const updateLayout = useGraphLayoutEngine(setLayout, repoPath || '', `${graphScopeKey}\0${revision}\0${historyVersion}`);
  const { workingTreeStatus, refreshWorkingTreeStatus, clearWorkingTreeStatus } = useCommitGraphWorkingTreeStatus({
    repoPath,
    externalWorkingTreeStatus,
    onRefreshWorkingTree,
  });

  useEffect(() => {
    onRepoClearedRef.current = onRepoCleared;
  }, [onRepoCleared]);

  useEffect(
    () => () => {
      requestGenerationRef.current += 1;
      cancelDeferredRetry(abortRetryTimeoutRef);
      if (scrollRestoreFrameRef.current !== null) {
        cancelDeferredFrame(scrollRestoreFrameRef.current);
        scrollRestoreFrameRef.current = null;
      }
    },
    [],
  );

  const refreshCommits = useCallback(
    async (mode: RefreshMode = 'reset', retryAttempt = 0) => {
      if (!repoPath || !gitClient.isAvailable()) return;

      const isAppend = mode === 'append';
      const isSync = mode === 'sync';
      const isQuick = mode === 'quick';
      if (!isAppend && appendInFlightRef.current) {
        pendingRefreshAfterAppendRef.current = mode;
        return;
      }
      if (isAppend && appendInFlightRef.current) {
        return;
      }

      const scrollContainer = logContainerRef.current?.parentElement ?? null;
      const forceTopOnRefresh = !isAppend && forceScrollToTopOnNextResetRef.current;
      const requestedLimitRaw = isAppend ? LOG_PAGE_SIZE : isQuick ? QUICK_REFRESH_LIMIT : LOG_PAGE_SIZE;
      const requestedLimit = Math.max(1, Math.min(requestedLimitRaw, LOG_MAX_LIMIT));
      const requestGeneration = ++requestGenerationRef.current;
      const requestRevision = historyRevision(repoPath);
      const requestHistoryVersion = gitHistoryVersion(repoPath);
      const isCurrent = () =>
        requestGeneration === requestGenerationRef.current &&
        requestRevision === historyRevision(repoPath) &&
        requestHistoryVersion === gitHistoryVersion(repoPath);
      let retryScheduled = false;
      cancelDeferredRetry(abortRetryTimeoutRef);
      setLoadError(null);
      // Loading belongs to the latest request, independently of whether the
      // graph's scroll container is mounted yet.
      if (isAppend) {
        appendInFlightRef.current = true;
        setLoadingMore(true);
      } else {
        setLoading(!layoutRef.current);
      }

      if ((isAppend || isSync || isQuick) && scrollContainer) {
        pendingScrollTopRef.current = forceTopOnRefresh || isQuick ? 0 : scrollContainer.scrollTop;
        pendingScrollHeightRef.current = isSync && !forceTopOnRefresh ? scrollContainer.scrollHeight : null;
        pendingScrollModeRef.current = forceTopOnRefresh ? 'reset' : isAppend ? 'append' : isQuick ? 'quick' : 'sync';
      } else {
        pendingScrollTopRef.current = forceTopOnRefresh ? 0 : scrollContainer ? scrollContainer.scrollTop : null;
        pendingScrollHeightRef.current = null;
        pendingScrollModeRef.current = 'reset';
      }

      const handleFailure = (error: unknown, gitError?: GitDiagnostic) => {
        if (isGitOperationAborted(gitError ?? error) && retryAttempt < 2) {
          retryScheduled = true;
          abortRetryTimeoutRef.current = window.setTimeout(
            () => {
              abortRetryTimeoutRef.current = null;
              if (isCurrent()) void refreshCommits(mode, retryAttempt + 1);
            },
            100 * (retryAttempt + 1),
          );
          return;
        }
        const message = errorMessage(error);
        setLoadError({ message, gitError });
        if (isRepoUnavailableError(gitError ?? message)) {
          setLayout(null);
          layoutRef.current = null;
          setCommitCount(0);
          commitCountRef.current = 0;
          setHasMoreCommits(false);
        }
        console.error('Failed to fetch commits:', error);
      };

      try {
        const scope = showSecondaryHistory ? 'all' : 'head';
        const offset = isAppend ? commitCountRef.current : 0;
        const result = await gitClient.getCommitLogPage({
          repoPath,
          limit: requestedLimit,
          offset,
          scope,
        });
        if (!isCurrent()) return;
        if (result.success) {
          setHeadProblem(null);
          const data = result.data;
          const parsedChunk = parseGitLog(data.raw || '').slice(0, requestedLimit);
          const visibleChunk = applyCachedStats(parsedChunk, data.stats || {});
          const hasMore = data.hasMore;
          const cacheKey = getGraphCacheKey(repoPath, showSecondaryHistory);
          if (isAppend) {
            const previous = layoutRef.current;
            const merged = reconcileCommitRefs(mergeUniqueCommits(previous?.nodes.map((node) => node.commit) ?? [], visibleChunk), data.refs);
            const nextCount = merged.length;
            commitCountRef.current = nextCount;
            setCommitCount(nextCount);
            setHasMoreCommits(hasMore);
            storeGraphCache(cacheKey, merged, hasMore);
            await updateLayout(merged, previous ?? undefined);
          } else if (isQuick || isSync) {
            const existing = layoutRef.current?.nodes.map((node) => node.commit) ?? [];
            const merged = mergeQuickRefreshCommits(existing, visibleChunk, data.refs ? { refs: data.refs, scope } : undefined);
            commitCountRef.current = merged.length;
            setCommitCount(merged.length);
            setHasMoreCommits(hasMore || merged.length > visibleChunk.length);
            storeGraphCache(cacheKey, merged, hasMore || merged.length > visibleChunk.length);
            await updateLayout(merged, layoutRef.current ?? undefined);
          } else {
            const normalized = reconcileCommitRefs(mergeUniqueCommits([], visibleChunk), data.refs);
            commitCountRef.current = normalized.length;
            setCommitCount(normalized.length);
            setHasMoreCommits(hasMore);
            storeGraphCache(cacheKey, normalized, hasMore);
            await updateLayout(normalized);
          }
        } else if (result.headProblem) {
          setHeadProblem(result.headProblem);
          setLayout(null);
          layoutRef.current = null;
          setCommitCount(0);
          commitCountRef.current = 0;
          setHasMoreCommits(false);
        } else {
          handleFailure(result.error, result.gitError);
        }
      } catch (e: unknown) {
        if (!isCurrent()) return;
        handleFailure(e);
      } finally {
        if (isCurrent()) {
          if (isAppend) {
            appendInFlightRef.current = false;
            setLoadingMore(false);
            if (pendingRefreshAfterAppendRef.current) {
              const pendingMode = pendingRefreshAfterAppendRef.current;
              pendingRefreshAfterAppendRef.current = null;
              queueMicrotask(() => {
                if (isCurrent()) void refreshCommits(pendingMode);
              });
            }
          } else if (!retryScheduled) {
            setLoading(false);
          }
        }
      }
    },
    [logContainerRef, repoPath, showSecondaryHistory, updateLayout],
  );

  const loadMoreCommits = useCallback(async () => {
    if (isInitialLoading || loadingMore || appendInFlightRef.current || !hasMoreCommits) return;
    await refreshCommits('append');
  }, [hasMoreCommits, isInitialLoading, loadingMore, refreshCommits]);

  useLayoutEffect(() => {
    if (!repoPath) {
      requestGenerationRef.current += 1;
      cancelDeferredRetry(abortRetryTimeoutRef);
      setLayout(null);
      setCommitCount(0);
      setLoading(false);
      setLoadingMore(false);
      setLoadError(null);
      setHeadProblem(null);
      commitCountRef.current = 0;
      setHasMoreCommits(true);
      clearWorkingTreeStatus();
      layoutRef.current = null;
      pendingScrollTopRef.current = null;
      pendingScrollHeightRef.current = null;
      appendInFlightRef.current = false;
      pendingRefreshAfterAppendRef.current = null;
      lastRepoPathRef.current = null;
      lastSecondaryHistoryRef.current = showSecondaryHistory;
      pendingScrollModeRef.current = null;
      forceScrollToTopOnNextResetRef.current = false;
      onRepoClearedRef.current?.();
      return;
    }

    const repoChanged = lastRepoPathRef.current !== repoPath;
    if (repoChanged) lastCommitHistoryVersionRef.current = historyVersion;
    const historyInvalidated = lastHistoryVersionRef.current !== historyVersion;
    lastHistoryVersionRef.current = historyVersion;
    if (historyInvalidated) {
      // A confirmed write takes priority over an older pagination request.
      // Keep the displayed layout, but prevent that request from publishing.
      requestGenerationRef.current += 1;
      appendInFlightRef.current = false;
      pendingRefreshAfterAppendRef.current = null;
      setLoadingMore(false);
    }
    const historyRewritten = lastRevisionRef.current !== revision;
    lastRevisionRef.current = revision;
    const historyModeChanged = lastSecondaryHistoryRef.current !== showSecondaryHistory;
    lastRepoPathRef.current = repoPath;
    lastSecondaryHistoryRef.current = showSecondaryHistory;
    if (repoChanged || historyModeChanged || historyRewritten) {
      requestGenerationRef.current += 1;
      cancelDeferredRetry(abortRetryTimeoutRef);
      // Drop previous-repo state immediately to avoid transient sync refreshes
      // restoring stale scroll positions while the new repo is loading.
      setLayout(null);
      layoutRef.current = null;
      setCommitCount(0);
      setLoading(false);
      setLoadingMore(false);
      setLoadError(null);
      commitCountRef.current = 0;
      setHasMoreCommits(true);
      clearWorkingTreeStatus();
      pendingScrollTopRef.current = null;
      pendingScrollHeightRef.current = null;
      pendingScrollModeRef.current = null;
      appendInFlightRef.current = false;
      pendingRefreshAfterAppendRef.current = null;
      forceScrollToTopOnNextResetRef.current = repoChanged;
      const cached = getGraphCacheEntry(repoPath, showSecondaryHistory);
      if (cached) {
        commitCountRef.current = cached.commits.length;
        setCommitCount(cached.commits.length);
        setHasMoreCommits(cached.hasMore);
        if (cached.layout) {
          setLayout(cached.layout);
          layoutRef.current = cached.layout;
        } else {
          // The live refresh below owns retry/error handling. Preparing the
          // preview must not leave an unhandled rejection if it is superseded.
          void updateLayout(cached.commits).catch(() => {});
        }
      }
    }

    const mode: RefreshMode = commitCountRef.current === 0 ? 'reset' : 'sync';

    void refreshCommits(mode);
    void refreshWorkingTreeStatus();
  }, [
    refreshCommits,
    refreshWorkingTreeStatus,
    refreshTrigger,
    repoPath,
    showSecondaryHistory,
    updateLayout,
    clearWorkingTreeStatus,
    revision,
    historyVersion,
  ]);

  useLayoutEffect(() => {
    if (layoutRef.current || !cachedAtMount?.layout) return;
    layoutRef.current = cachedAtMount.layout;
    setLayout(cachedAtMount.layout);
    setCommitCount(cachedAtMount.commits.length);
    setHasMoreCommits(cachedAtMount.hasMore);
  }, [cachedAtMount]);

  useEffect(() => {
    if (commitRefreshTrigger === lastCommitRefreshTriggerRef.current) return;
    lastCommitRefreshTriggerRef.current = commitRefreshTrigger;
    const historyInvalidated = lastCommitHistoryVersionRef.current !== historyVersion;
    lastCommitHistoryVersionRef.current = historyVersion;
    if (!repoPath) return;
    if (historyInvalidated) {
      // The mutation already scheduled fresh history. Preserve the commit
      // action's scroll-to-head behavior without starting a second log read.
      const scrollContainer = logContainerRef.current?.parentElement;
      if (scrollContainer) scrollContainer.scrollTop = 0;
      pendingScrollTopRef.current = 0;
      pendingScrollHeightRef.current = null;
      pendingScrollModeRef.current = 'quick';
      return;
    }
    void refreshCommits('quick');
    void refreshWorkingTreeStatus();
  }, [commitRefreshTrigger, refreshCommits, refreshWorkingTreeStatus, repoPath, historyVersion, logContainerRef]);

  useEffect(() => {
    if (!layoutBelongsToRepository) return;
    layoutRef.current = layout;
    if (layout && repoPath)
      storeGraphCache(
        getGraphCacheKey(repoPath, showSecondaryHistory),
        layout.nodes.map((node) => node.commit),
        hasMoreCommits,
        layout,
      );
  }, [layout, repoPath, showSecondaryHistory, hasMoreCommits, layoutBelongsToRepository]);

  useEffect(() => {
    commitCountRef.current = commitCount;
  }, [commitCount]);

  useEffect(() => {
    if (pendingScrollTopRef.current === null) return;
    scrollRestoreFrameRef.current = requestDeferredFrame(() => {
      scrollRestoreFrameRef.current = null;
      const scrollContainer = logContainerRef.current?.parentElement;
      if (!scrollContainer) {
        pendingScrollTopRef.current = null;
        pendingScrollHeightRef.current = null;
        pendingScrollModeRef.current = null;
        onRepoClearedRef.current?.();
        return;
      }

      const previousTop = pendingScrollTopRef.current;
      const previousHeight = pendingScrollHeightRef.current;
      const restoreMode = pendingScrollModeRef.current;
      if (previousTop === null) return;

      if (restoreMode === 'sync' && typeof previousHeight === 'number') {
        const deltaHeight = scrollContainer.scrollHeight - previousHeight;
        scrollContainer.scrollTop = Math.max(0, previousTop + deltaHeight);
      } else {
        scrollContainer.scrollTop = previousTop;
      }

      // A repository change can trigger several refreshes before any resulting
      // layout commits. Keep every one of those refreshes pinned to the top; only
      // release the marker after the first new layout was actually rendered.
      if (restoreMode === 'reset') {
        forceScrollToTopOnNextResetRef.current = false;
      }

      pendingScrollTopRef.current = null;
      pendingScrollHeightRef.current = null;
      pendingScrollModeRef.current = null;
    });

    return () => {
      if (scrollRestoreFrameRef.current !== null) {
        cancelDeferredFrame(scrollRestoreFrameRef.current);
        scrollRestoreFrameRef.current = null;
      }
    };
  }, [layout, logContainerRef]);

  useCommitGraphAutoLoad({
    logContainerRef,
    loading: isInitialLoading,
    loadingMore,
    hasMoreCommits,
    loadMoreCommits,
  });

  const loadedCommitHashes = layout?.nodes.map((node) => node.commit.hash).join('\0') || '';
  const requestCommitStats = useCommitGraphStats({ repoPath, scopeKey: graphScopeKey, revision, loadedCommitHashes, setLayout });

  useEffect(() => {
    if (!layout || !repoPath) return;
    const missing = layout.nodes.filter((node) => node.commit.statsState === 'missing' || node.commit.statsState === 'error').map((node) => node.commit.hash);
    const enqueue = async () => {
      for (let offset = 0; offset < missing.length; offset += 500) {
        await requestCommitStats(missing.slice(offset, offset + 500), 'background');
      }
    };
    void enqueue();
  }, [layout, loadedCommitHashes, repoPath, requestCommitStats]);

  return {
    layout,
    commitCount,
    workingTreeStatus,
    loading: isInitialLoading,
    loadingMore,
    loadError:
      loadError && (loadError.gitError ? formatGitFailureMessage(loadError.gitError, t, loadError.message) : loadError.message || t('ui.failures.commitsRead')),
    headProblem,
    hasMoreCommits,
    refreshCommits,
    loadMoreCommits,
    refreshWorkingTreeStatus,
    requestCommitStats,
  };
};
