// @vitest-environment jsdom

import { act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GraphLayout } from '@/utils/graphLayout';
import { useCommitGraphViewport } from './useCommitGraphViewport';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('useCommitGraphViewport initial measurement', () => {
  it('updates only at row boundaries without a synchronous clientHeight read during resize', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    let resizeCallback: ResizeObserverCallback | undefined;
    let observedElement: Element | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resizeCallback = callback;
        }
        observe(target: Element) {
          observedElement = target;
        }
        disconnect() {}
      },
    );
    const clientHeight = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
    const layout: GraphLayout = { nodes: [], edges: [], maxLane: 0 };
    let viewport: ReturnType<typeof useCommitGraphViewport> | null = null;
    document.body.innerHTML = '<div id="root"></div>';
    const root = createRoot(document.getElementById('root')!);
    let renders = 0;
    const Harness = () => {
      renders++;
      const logContainerRef = useRef<HTMLDivElement>(null);
      viewport = useCommitGraphViewport({
        logContainerRef,
        layout,
        repoPath: 'C:/repo',
        workingTreeStatus: null,
        hasMoreCommits: false,
        loadingMore: false,
        loading: false,
        loadMoreCommits: vi.fn().mockResolvedValue(undefined),
      });
      return createElement('div', null, createElement('div', { ref: logContainerRef }));
    };

    act(() => root.render(createElement(Harness)));
    expect(clientHeight).not.toHaveBeenCalled();
    act(() => {
      resizeCallback?.([{ target: observedElement!, contentRect: { height: 640 } } as ResizeObserverEntry], {} as ResizeObserver);
    });
    expect(viewport!.viewportRows).toEqual({ start: 0, end: 15 });
    const rendersBeforeResize = renders;
    for (let height = 641; height <= 660; height++) {
      act(() => resizeCallback?.([{ target: observedElement!, contentRect: { height } } as ResizeObserverEntry], {} as ResizeObserver));
    }
    expect(renders - rendersBeforeResize).toBe(0);
    act(() => resizeCallback?.([{ target: observedElement!, contentRect: { height: 661 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(viewport!.viewportRows).toEqual({ start: 0, end: 16 });
    (observedElement as HTMLElement).scrollTop = 44.5;
    act(() => resizeCallback?.([{ target: observedElement!, contentRect: { height: 660 } } as ResizeObserverEntry], {} as ResizeObserver));
    expect(viewport!.viewportRows).toEqual({ start: 1, end: 17 });
    expect(clientHeight).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
