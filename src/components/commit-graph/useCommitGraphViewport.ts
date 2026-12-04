import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { GitStatusDetailed } from '@/utils/gitParsing';
import type { GraphLayout } from '@/utils/graphLayout';
import { ROW_HEIGHT } from './commitGraphConstants';
import { findCommitIndexByNavigationTarget } from './commitGraphRefs';

const NAVIGATION_MAX_LOAD_ATTEMPTS = 50;

type CommitNavigationRequest = {
  hash: string;
  requestId: number;
};

type UseCommitGraphViewportParams = {
  logContainerRef: RefObject<HTMLDivElement | null>;
  layout: GraphLayout | null;
  repoPath: string | null;
  navigationRequest?: CommitNavigationRequest | null;
  onNavigationRequestHandled?: (requestId: number) => void;
  workingTreeStatus: GitStatusDetailed | null;
  hasMoreCommits: boolean;
  loadingMore: boolean;
  loading: boolean;
  loadMoreCommits: () => Promise<void>;
};

export const useCommitGraphViewport = ({
  logContainerRef,
  layout,
  repoPath,
  navigationRequest,
  onNavigationRequestHandled,
  workingTreeStatus,
  hasMoreCommits,
  loadingMore,
  loading,
  loadMoreCommits,
}: UseCommitGraphViewportParams) => {
  const measuredHeight = useRef(800);
  const [viewportRows, setViewportRows] = useState({ start: 0, end: Math.ceil(measuredHeight.current / ROW_HEIGHT) });
  const lastViewportRows = useRef(viewportRows);
  const navigationAttemptRef = useRef<{ requestId: number; attempts: number } | null>(null);
  const completedNavigationRequestIdRef = useRef<number | null>(null);
  const navigationRetryFrameRef = useRef<number | null>(null);
  const [navigationRetryTick, setNavigationRetryTick] = useState(0);

  const requestNavigationRetry = useCallback(() => {
    if (navigationRetryFrameRef.current !== null) return;
    navigationRetryFrameRef.current = window.requestAnimationFrame(() => {
      navigationRetryFrameRef.current = null;
      setNavigationRetryTick((current) => current + 1);
    });
  }, []);

  const completeNavigationRequest = useCallback(
    (requestId: number) => {
      navigationAttemptRef.current = null;
      completedNavigationRequestIdRef.current = requestId;
      onNavigationRequestHandled?.(requestId);
    },
    [onNavigationRequestHandled],
  );

  useEffect(
    () => () => {
      if (navigationRetryFrameRef.current !== null) {
        window.cancelAnimationFrame(navigationRetryFrameRef.current);
        navigationRetryFrameRef.current = null;
      }
    },
    [],
  );

  const syncViewportRows = useCallback((scrollTop: number, height: number) => {
    if (height > 0) measuredHeight.current = height;
    const start = Math.floor(scrollTop / ROW_HEIGHT);
    const end = Math.ceil((scrollTop + measuredHeight.current) / ROW_HEIGHT);
    // Scrolling and resizing within the same rows only move existing DOM.
    if (start === lastViewportRows.current.start && end === lastViewportRows.current.end) return;
    lastViewportRows.current = { start, end };
    setViewportRows(lastViewportRows.current);
  }, []);

  const scrollToCommitIndex = useCallback(
    (nodeIndex: number) => {
      const container = logContainerRef.current?.parentElement;
      if (!container || nodeIndex < 0) return;
      const workingTreeRowOffset =
        workingTreeStatus && (workingTreeStatus.staged.length > 0 || workingTreeStatus.unstaged.length > 0 || workingTreeStatus.untracked.length > 0) ? 1 : 0;
      const rowTop = (nodeIndex + workingTreeRowOffset) * ROW_HEIGHT;
      const height = container.clientHeight;
      const targetTop = Math.max(0, rowTop - Math.max(0, (height - ROW_HEIGHT) / 2));
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
      syncViewportRows(targetTop, height);
    },
    [logContainerRef, syncViewportRows, workingTreeStatus],
  );

  useEffect(() => {
    if (!layout) return;
    const container = logContainerRef.current?.parentElement;
    if (!container) return;

    const onScroll = () => {
      syncViewportRows(container.scrollTop, container.clientHeight);
    };
    let resizeObserver: ResizeObserver | null = null;
    let initialFrameId: number | null = null;
    let initialTimeoutId: number | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries.find((candidate) => candidate.target === container);
        if (entry) syncViewportRows(container.scrollTop, entry.contentRect.height);
      });
      resizeObserver.observe(container);
    } else {
      if (typeof window.requestAnimationFrame === 'function') {
        initialFrameId = window.requestAnimationFrame(onScroll);
      } else {
        initialTimeoutId = window.setTimeout(onScroll, 0);
      }
    }

    container.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      if (initialFrameId !== null) window.cancelAnimationFrame(initialFrameId);
      if (initialTimeoutId !== null) window.clearTimeout(initialTimeoutId);
      container.removeEventListener('scroll', onScroll);
      resizeObserver?.disconnect();
    };
  }, [layout, logContainerRef, repoPath, syncViewportRows]);

  useEffect(() => {
    if (!navigationRequest || !layout) return;
    if (completedNavigationRequestIdRef.current === navigationRequest.requestId) return;

    if (navigationAttemptRef.current?.requestId !== navigationRequest.requestId) {
      navigationAttemptRef.current = { requestId: navigationRequest.requestId, attempts: 0 };
    }

    const nodeIndex = findCommitIndexByNavigationTarget(layout.nodes, navigationRequest.hash);
    if (nodeIndex >= 0) {
      const container = logContainerRef.current?.parentElement;
      if (!container || container.clientHeight <= 0 || container.scrollHeight <= 0) {
        requestNavigationRetry();
        return;
      }

      const workingTreeRowOffset =
        workingTreeStatus && (workingTreeStatus.staged.length > 0 || workingTreeStatus.unstaged.length > 0 || workingTreeStatus.untracked.length > 0) ? 1 : 0;
      const rowTop = (nodeIndex + workingTreeRowOffset) * ROW_HEIGHT;
      const targetTop = Math.max(0, rowTop - Math.max(0, (container.clientHeight - ROW_HEIGHT) / 2));
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
      completeNavigationRequest(navigationRequest.requestId);
      return;
    }

    if (!hasMoreCommits) {
      completeNavigationRequest(navigationRequest.requestId);
      return;
    }
    if (loadingMore || loading) return;

    const attempts = navigationAttemptRef.current?.attempts ?? 0;
    if (attempts >= NAVIGATION_MAX_LOAD_ATTEMPTS) {
      completeNavigationRequest(navigationRequest.requestId);
      return;
    }

    navigationAttemptRef.current = {
      requestId: navigationRequest.requestId,
      attempts: attempts + 1,
    };
    void loadMoreCommits();
  }, [
    hasMoreCommits,
    completeNavigationRequest,
    layout,
    loadMoreCommits,
    loading,
    loadingMore,
    logContainerRef,
    navigationRetryTick,
    navigationRequest,
    requestNavigationRetry,
    workingTreeStatus,
  ]);

  return {
    viewportRows,
    scrollToCommitIndex,
  };
};
