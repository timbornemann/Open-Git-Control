import { useEffect, useId, useMemo, useState } from 'react';
import { useI18n } from '@/i18n';
import type { AnalyticsChanges } from '@/shared/ipc/repositoryAnalytics';
import { count } from './AnalyticsCharts';
import { AnalyticsHotspotTooltip } from './AnalyticsHotspotTooltip';
import { analyticsTreemapLayout, treemapHeadingHeight, treemapNeighbor, type TreemapRect } from './analyticsTreemapLayout';
import { useAnalyticsSize } from './useAnalyticsSize';
import './analyticsHeatmap.css';

type Target = { path: string; anchor: HTMLButtonElement };
type Props = {
  rows: AnalyticsChanges[];
  maxChanges?: number;
  directory?: boolean;
  preview?: boolean;
  onFile: (path: string, hash: string) => void;
  onPath: (path: string) => void;
};

function alignedSpan(start: number, size: number) {
  const first = Math.round(start),
    last = Math.round(start + size);
  // Preserve tiny files rather than rounding both edges to the same pixel.
  return last > first ? [first, last - first] : [start, size];
}

export function AnalyticsHotspotHeatmap({ rows, maxChanges = 0, directory = false, preview = false, onFile, onPath }: Props) {
  const { t, locale } = useI18n();
  const { ref, width, height } = useAnalyticsSize();
  const { tiles, groups } = useMemo(() => analyticsTreemapLayout(rows, width, height), [rows, width, height]);
  const position = (rect: TreemapRect, gutter = false) => {
    const [x, w] = alignedSpan(rect.x, rect.width),
      [y, h] = alignedSpan(rect.y, rect.height);
    const insetX = gutter ? Math.min(1, w / 4) : 0,
      insetY = gutter ? Math.min(1, h / 4) : 0;
    return {
      left: x + insetX,
      top: y + insetY,
      width: w - insetX * 2,
      height: h - insetY * 2,
    };
  };
  const tooltipId = useId();
  const [hovered, setHovered] = useState<Target | null>(null);
  const [focused, setFocused] = useState<Target | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const target = hovered ?? focused;
  const active = target?.anchor.isConnected ? rows.find((row) => row.path === target.path) : undefined;
  const max = Math.max(1, maxChanges, ...rows.map((row) => row.changes));
  const tooltipVisible = !!active && !!target && !dismissed;
  useEffect(() => {
    if (!tooltipVisible) return;
    const dismiss = () => setDismissed(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [tooltipVisible]);
  if (!rows.length) return null;
  const pathLabel = (row: AnalyticsChanges) => (directory && row.path === '.' ? t('ui.analyticsHotspotHeatmap.repositoryRoot') : row.path);
  const changeLabel = (row: AnalyticsChanges) => `${count(row.changes, locale)} ${t('ui.analyticsHotspotHeatmap.changeCount', { count: row.changes })}`;
  const open = (row: AnalyticsChanges) => {
    setDismissed(true);
    if (directory) onPath(row.path === '.' ? '' : row.path);
    else onFile(row.path, row.hash);
  };
  return (
    <div className={`analytics-heatmap${preview ? ' analytics-heatmap--preview' : ''}`}>
      <div className="analytics-heatmap-caption">
        <span title={t('ui.analyticsHotspotHeatmap.groupedByDirectoryAreaAndColorShow')}>
          {preview
            ? t('ui.analyticsHotspotHeatmap.rowsCountRowsCount2', {
                rowsCount: count(rows.length, locale),
                rowsCount2: t('ui.analyticsHotspotHeatmap.fileCount', { count: rows.length }),
              })
            : t('ui.analyticsHotspotHeatmap.groupedByDirectory')}
          {' · '}
          {preview ? t('ui.analyticsHotspotHeatmap.changes2') : t('ui.analyticsHotspotHeatmap.areaColorChanges')}
        </span>
        <div
          className="analytics-heatmap-legend"
          aria-label={t('ui.analyticsHotspotHeatmap.colorScaleChangeFrequencyUpToCount', { count: count(max, locale) })}
        >
          <span>{t('ui.analyticsHotspotHeatmap.fewer')}</span>
          <span className="analytics-heatmap-scale" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((level) => (
              <i key={level} className={`analytics-heatmap-level--${level}`} />
            ))}
          </span>
          <span>{count(max, locale)}</span>
        </div>
      </div>
      <div ref={ref} className="analytics-heatmap-grid analytics-treemap" role="group" aria-label={t('ui.analyticsHotspotHeatmap.changeHotspotsTreemap')}>
        {groups.map((group) => (
          <div key={group.path} className="analytics-treemap-group" data-depth={group.depth} style={position(group)} aria-hidden="true">
            {group.label && <span style={{ height: treemapHeadingHeight }}>{group.path}</span>}
          </div>
        ))}
        {tiles.map((tile) => {
          const row = tile.row;
          const level = Math.max(1, Math.min(5, Math.ceil((row.changes / max) * 5)));
          return (
            <button
              key={row.path}
              type="button"
              data-path={row.path}
              style={position(tile, true)}
              className={`analytics-heatmap-cell analytics-heatmap-level--${level}${active?.path === row.path ? ' is-highlighted' : ''}`}
              aria-label={`${pathLabel(row)}: ${changeLabel(row)}`}
              aria-describedby={tooltipVisible && active.path === row.path ? tooltipId : undefined}
              onMouseEnter={(event) => {
                setHovered({ path: row.path, anchor: event.currentTarget });
                setDismissed(false);
              }}
              onMouseLeave={() => setHovered(null)}
              onFocus={(event) => {
                setHovered(null);
                setFocused({ path: row.path, anchor: event.currentTarget });
                setDismissed(false);
              }}
              onBlur={() => setFocused(null)}
              onKeyDown={(event) => {
                if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
                event.preventDefault();
                const path = event.key === 'Home' ? rows[0].path : event.key === 'End' ? rows.at(-1)!.path : treemapNeighbor(tiles, row.path, event.key);
                const buttons = event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('.analytics-heatmap-cell');
                [...buttons].find((button) => button.dataset.path === path)?.focus();
              }}
              onClick={() => open(row)}
            >
              {tile.width >= 75 && tile.height >= 42 && <small aria-hidden="true">{row.path.split('/').at(-1)}</small>}
              {tile.width >= 25 && tile.height >= 23 && <span aria-hidden="true">{count(row.changes, locale)}</span>}
            </button>
          );
        })}
      </div>
      {tooltipVisible && <AnalyticsHotspotTooltip id={tooltipId} anchor={target.anchor} row={active} directory={directory} />}
    </div>
  );
}
