import { useCallback, useEffect, useRef, useState } from 'react';
import { APPLICATION_LAYOUT_RESET_EVENT, CONTENT_PANE_RATIO_STORAGE_KEY, INSPECTOR_PANE_WIDTH_STORAGE_KEY } from '@/utils/layoutPreferences';

export const PRIMARY_PANE_DEFAULT_RATIO = 0.7;
export const PRIMARY_PANE_MIN_WIDTH = 320;
export const INSPECTOR_PANE_MIN_WIDTH = 280;
const CONTENT_RESIZER_WIDTH = 8;
const MAIN_CONTENT_MIN_WIDTH = PRIMARY_PANE_MIN_WIDTH + INSPECTOR_PANE_MIN_WIDTH + CONTENT_RESIZER_WIDTH;

export const useMainViewPaneResizer = () => {
  const [primaryPaneRatio, setPrimaryPaneRatio] = useState(() => {
    const storedRatioRaw = window.localStorage.getItem(CONTENT_PANE_RATIO_STORAGE_KEY);
    const storedRatio = storedRatioRaw === null ? Number.NaN : Number(storedRatioRaw);
    return Number.isFinite(storedRatio) && storedRatio > 0 && storedRatio < 1 ? storedRatio : PRIMARY_PANE_DEFAULT_RATIO;
  });
  const [preferredInspectorWidth, setPreferredInspectorWidth] = useState<number | null>(() => {
    const storedWidthRaw = window.localStorage.getItem(INSPECTOR_PANE_WIDTH_STORAGE_KEY);
    const storedWidth = storedWidthRaw === null ? Number.NaN : Number(storedWidthRaw);
    return Number.isFinite(storedWidth) && storedWidth > 0 ? Math.round(storedWidth) : null;
  });
  const [isContentResizing, setIsContentResizing] = useState(false);
  const contentAreaRef = useRef<HTMLDivElement | null>(null);
  const contentResizeActiveRef = useRef(false);
  const contentResizeRectRef = useRef<{ left: number; width: number } | null>(null);
  const pendingResizeRef = useRef<{ ratio: number; inspectorWidth: number } | null>(null);
  const resizeFrameRef = useRef<number | null>(null);

  // Flexbox keeps the chosen inspector width as the window changes size.
  const primaryPaneBasis =
    preferredInspectorWidth === null ? `${(primaryPaneRatio * 100).toFixed(2)}%` : `calc(100% - ${preferredInspectorWidth + CONTENT_RESIZER_WIDTH}px)`;

  const handleContentResizeStart = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const rect = contentAreaRef.current?.getBoundingClientRect();
    contentResizeRectRef.current = rect && rect.width > 0 ? { left: rect.left, width: rect.width } : null;
    contentResizeActiveRef.current = true;
    setIsContentResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleLayoutReset = () => {
      contentResizeActiveRef.current = false;
      pendingResizeRef.current = null;
      if (resizeFrameRef.current !== null) {
        window.cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
      setIsContentResizing(false);
      setPrimaryPaneRatio(PRIMARY_PANE_DEFAULT_RATIO);
      setPreferredInspectorWidth(null);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener(APPLICATION_LAYOUT_RESET_EVENT, handleLayoutReset);
    return () => window.removeEventListener(APPLICATION_LAYOUT_RESET_EVENT, handleLayoutReset);
  }, []);

  useEffect(() => {
    const applyPendingResize = () => {
      resizeFrameRef.current = null;
      const pending = pendingResizeRef.current;
      if (!pending) return;
      setPreferredInspectorWidth(pending.inspectorWidth);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!contentResizeActiveRef.current) return;
      const rect = contentResizeRectRef.current;
      if (!rect) return;
      if (rect.width <= 0) return;

      const minPrimaryPx = PRIMARY_PANE_MIN_WIDTH;
      const maxPrimaryPx = Math.max(minPrimaryPx, rect.width - INSPECTOR_PANE_MIN_WIDTH - CONTENT_RESIZER_WIDTH);
      const rawPrimaryPx = event.clientX - rect.left;
      const clampedPrimaryPx = Math.min(maxPrimaryPx, Math.max(minPrimaryPx, rawPrimaryPx));
      const nextRatio = clampedPrimaryPx / Math.max(rect.width, MAIN_CONTENT_MIN_WIDTH);
      const nextInspectorWidth = Math.max(INSPECTOR_PANE_MIN_WIDTH, Math.round(rect.width - clampedPrimaryPx - CONTENT_RESIZER_WIDTH));

      pendingResizeRef.current = { ratio: nextRatio, inspectorWidth: nextInspectorWidth };
      if (resizeFrameRef.current !== null) return;

      // The graph lives in this pane. Pointer events can arrive much faster
      // than the display refresh rate, so render at most once per frame.
      if (typeof window.requestAnimationFrame === 'function') {
        resizeFrameRef.current = window.requestAnimationFrame(applyPendingResize);
      } else {
        applyPendingResize();
      }
    };

    const stopResize = () => {
      if (!contentResizeActiveRef.current) return;
      contentResizeActiveRef.current = false;
      contentResizeRectRef.current = null;
      if (resizeFrameRef.current !== null) {
        window.cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
      applyPendingResize();
      const split = pendingResizeRef.current;
      if (split) {
        window.localStorage.setItem(CONTENT_PANE_RATIO_STORAGE_KEY, String(split.ratio));
        window.localStorage.setItem(INSPECTOR_PANE_WIDTH_STORAGE_KEY, String(split.inspectorWidth));
        pendingResizeRef.current = null;
      }
      setIsContentResizing(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', stopResize);
    window.addEventListener('pointercancel', stopResize);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', stopResize);
      window.removeEventListener('pointercancel', stopResize);
      if (resizeFrameRef.current !== null) {
        window.cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
      pendingResizeRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  return {
    primaryPaneBasis,
    isContentResizing,
    contentAreaRef,
    handleContentResizeStart,
  };
};
