import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FileEntry } from '@/utils/gitParsing';
import { useI18n } from '@/i18n';
import { StagingFileRow } from './StagingFileRow';
import type { DiffStats, FileSection } from './types';
import type { useFileOperations } from './useFileOperations';

const rowHeight = 40;
const headerHeight = 32;
const overscan = 8 * rowHeight;
const fullListLimit = 32;
const listStyle = { '--staging-row-height': `${rowHeight}px`, '--staging-header-height': `${headerHeight}px` } as CSSProperties;

type StagingFileSectionsProps = {
  visibleStaged: FileEntry[];
  visibleUnstaged: FileEntry[];
  visibleUntracked: FileEntry[];
  fileOps: ReturnType<typeof useFileOperations>;
  onSelectFileInspect?: (filePath: string, source: 'staged' | 'unstaged') => void;
  selectedFile?: { path: string; source: 'staged' | 'unstaged' } | null;
};

type GroupAction = { tutorial: string; text: string; title: string; run: () => void; destructive?: boolean };
type Group = {
  section: FileSection;
  label: string;
  color: string;
  files: FileEntry[];
  actions: GroupAction[];
  stats?: DiffStats;
};
type GroupLayout = Group & { expanded: boolean; filesTop: number };
type FocusedFile = { section: FileSection; path: string };
type Viewport = { top: number; height: number };
type ViewportKey = 'shared' | FileSection;
const initialViewport: Viewport = { top: 0, height: rowHeight };

function revealRow(element: HTMLDivElement, top: number, header: number, fallbackHeight: number) {
  const height = element.clientHeight || fallbackHeight;
  if (top < element.scrollTop + header) {
    element.scrollTop = Math.max(0, top - header);
  } else if (top + rowHeight > element.scrollTop + height) {
    element.scrollTop = top + rowHeight - height;
  }
}

function mountedRowIndexes(count: number, filesTop: number, viewport: Viewport, focusedIndex: number) {
  const clamp = (index: number) => Math.max(0, Math.min(count, index));
  const renderAll = count <= fullListLimit;
  const start = renderAll ? 0 : clamp(Math.floor((viewport.top - overscan - filesTop) / rowHeight));
  const end = renderAll ? count : clamp(Math.ceil((viewport.top + viewport.height + overscan - filesTop) / rowHeight));
  const indexes = Array.from({ length: end - start }, (_, index) => start + index);
  // Keep a focused row mounted when a snapshot inserts files above it or the user scrolls away.
  if (focusedIndex >= 0 && focusedIndex < start) indexes.unshift(focusedIndex);
  if (focusedIndex >= end && focusedIndex < count) indexes.push(focusedIndex);
  return indexes;
}

export function StagingFileSections({
  visibleStaged,
  visibleUnstaged,
  visibleUntracked,
  fileOps,
  onSelectFileInspect,
  selectedFile,
}: StagingFileSectionsProps) {
  const { t, locale } = useI18n();
  const id = useId();
  const viewportRef = useRef<HTMLDivElement>(null);
  const sectionViewportRefs = useRef<Partial<Record<FileSection, HTMLDivElement | null>>>({});
  const wasSplit = useRef(false);
  const pendingFocus = useRef<(FocusedFile & { index: number }) | null>(null);
  const [availableHeight, setAvailableHeight] = useState(0);
  const [viewports, setViewports] = useState<Partial<Record<ViewportKey, Viewport>>>({});
  const [collapsed, setCollapsed] = useState<Partial<Record<FileSection, boolean>>>({});
  const [collapsedMatches, setCollapsedMatches] = useState<Partial<Record<FileSection, boolean>>>({});
  const [focusedFile, setFocusedFile] = useState<FocusedFile | null>(null);
  const { isFiltering, status } = fileOps;
  const query = fileOps.searchQuery.trim().toLowerCase();
  const allLabel = isFiltering ? t('ui.stagingFileSections.allMatches') : t('generated.components.layout.sidebar.githubconnectedcontent.all_2ba206ff');

  const measureViewport = useCallback((key: ViewportKey, element: HTMLDivElement) => {
    const { scrollTop, clientHeight } = element;
    setViewports((previous) => {
      const current = previous[key] ?? initialViewport;
      const height = clientHeight || current.height;
      return current.top === scrollTop && current.height === height ? previous : { ...previous, [key]: { top: scrollTop, height } };
    });
  }, []);

  const groups: Group[] = [
    {
      section: 'staged',
      label: t('ui.stagingFileSections.staged'),
      color: 'var(--status-success)',
      files: visibleStaged,
      stats: fileOps.stagedStats,
      actions: [
        {
          tutorial: 'unstage-section',
          text: `− ${allLabel}`,
          title: isFiltering
            ? t('ui.stagingFileSections.unstageDisplayedFiles')
            : t('generated.components.staging_area.stagingfilesections.unstage_all_13421edd'),
          run: fileOps.unstageAll,
        },
      ],
    },
    {
      section: 'unstaged',
      label: t('ui.stagingFileSections.unstaged'),
      color: 'var(--status-warning)',
      files: visibleUnstaged,
      stats: fileOps.unstagedStats,
      actions: [
        {
          tutorial: 'stage-modified-section',
          text: `+ ${allLabel}`,
          title: t('ui.stagingFileSections.stageAllDisplayedChangesInThisSection'),
          run: fileOps.stageAllUnstaged,
        },
        {
          tutorial: 'discard-modified-section',
          text: '×',
          title: t('ui.stagingFileSections.discardAllDisplayedUnstagedChanges'),
          run: fileOps.discardAll,
          destructive: true,
        },
      ],
    },
    {
      section: 'untracked',
      label: t('ui.stagingFileSections.untracked'),
      color: 'var(--status-untracked)',
      files: visibleUntracked,
      actions: [
        {
          tutorial: 'stage-untracked-section',
          text: `+ ${allLabel}`,
          title: t('ui.stagingFileSections.stageAllDisplayedUntrackedFiles'),
          run: fileOps.stageAllUntracked,
        },
      ],
    },
  ];
  const focusedFiles = groups.find((group) => group.section === focusedFile?.section)?.files;
  const focusedPath = focusedFile?.path;
  const focusedIndex = useMemo(() => focusedFiles?.findIndex((file) => file.path === focusedPath) ?? -1, [focusedFiles, focusedPath]);

  let nextHeaderTop = 0;
  const layout: GroupLayout[] = groups
    .filter((group) => group.files.length > 0)
    .map((group) => {
      const expanded = !(isFiltering ? collapsedMatches : collapsed)[group.section];
      const filesTop = nextHeaderTop + headerHeight;
      nextHeaderTop = filesTop + (expanded ? group.files.length * rowHeight : 0);
      return { ...group, expanded, filesTop };
    });
  const split = layout.length > 1 && availableHeight >= layout.length * (headerHeight + rowHeight);
  const visibleSections = layout.map(({ section }) => section).join(',');

  useLayoutEffect(() => {
    if (wasSplit.current === split) return;
    wasSplit.current = split;
    const shared = viewportRef.current;
    if (!shared) return;

    const expanded = layout.filter((group) => group.expanded);
    const sharedTop = viewports.shared?.top ?? 0;
    const focusedGroup = expanded.find((group) => group.section === focusedFile?.section);
    const activeGroup =
      focusedGroup ??
      expanded.find(
        (group) =>
          selectedFile?.source === (group.section === 'staged' ? 'staged' : 'unstaged') && group.files.some((file) => file.path === selectedFile?.path),
      );

    if (split) {
      const firstVisible = expanded.find((group) => group.filesTop + group.files.length * rowHeight > sharedTop + headerHeight);
      for (const group of expanded) {
        const element = sectionViewportRefs.current[group.section];
        if (!element) continue;
        element.scrollTop = group === firstVisible ? Math.max(0, sharedTop + headerHeight - group.filesTop) : (viewports[group.section]?.top ?? 0);
      }
    } else {
      const anchor = activeGroup ?? expanded.find((group) => (viewports[group.section]?.top ?? 0) > 0);
      shared.scrollTop = anchor ? anchor.filesTop - headerHeight + (viewports[anchor.section]?.top ?? 0) : sharedTop;
    }

    if (activeGroup) {
      const path = focusedGroup ? focusedFile?.path : selectedFile?.path;
      const index = activeGroup.files.findIndex((file) => file.path === path);
      const element = split ? sectionViewportRefs.current[activeGroup.section] : shared;
      if (element && index >= 0) {
        revealRow(element, (split ? 0 : activeGroup.filesTop) + index * rowHeight, split ? 0 : headerHeight, rowHeight);
      }
    }
  }, [split, layout, viewports, focusedFile, selectedFile]);

  useLayoutEffect(() => {
    const shared = viewportRef.current;
    if (!shared) return;
    const pane = shared.closest<HTMLElement>('.working-tree-inspector__staging');
    const sections = Object.entries(sectionViewportRefs.current) as [FileSection, HTMLDivElement | null][];
    const measure = () => {
      const height = shared.clientHeight;
      if (!height) return;
      // The inspector can give its staging content a minimum height larger than the visible pane.
      const inset = pane ? shared.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop : 0;
      setAvailableHeight(pane ? Math.min(height, Math.max(0, pane.clientHeight - inset)) : height);
      if (split) {
        for (const [section, element] of sections) {
          if (element && !element.hidden) measureViewport(section, element);
        }
      } else {
        measureViewport('shared', shared);
      }
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(shared);
    if (pane) observer.observe(pane);
    if (split) {
      for (const [, element] of sections) {
        if (element) observer.observe(element);
      }
    }
    return () => observer.disconnect();
  }, [measureViewport, split, visibleSections]);

  useLayoutEffect(() => {
    if (viewportRef.current) viewportRef.current.scrollTop = 0;
    for (const element of Object.values(sectionViewportRefs.current)) {
      if (element) element.scrollTop = 0;
    }
    setViewports((previous) => {
      const scrolled = Object.entries(previous).filter(([, viewport]) => viewport.top !== 0);
      return scrolled.length ? { ...previous, ...Object.fromEntries(scrolled.map(([key, viewport]) => [key, { ...viewport, top: 0 }])) } : previous;
    });
    setCollapsedMatches((previous) => (Object.keys(previous).length ? {} : previous));
  }, [query]);

  const applyPendingFocus = () => {
    const target = pendingFocus.current;
    if (!target) return;
    const row = viewportRef.current?.querySelector<HTMLElement>(`[data-tutorial="${target.section}-files"] [data-staging-row="${target.index}"]`);
    if (row?.getAttribute('aria-label') !== target.path) return;
    pendingFocus.current = null;
    row.focus({ preventScroll: true });
  };
  useLayoutEffect(applyPendingFocus);

  const focusRow = (group: GroupLayout, index: number) => {
    const key = split ? group.section : 'shared';
    const element = split ? sectionViewportRefs.current[group.section] : viewportRef.current;
    if (!element) return;
    pendingFocus.current = { section: group.section, path: group.files[index].path, index };
    revealRow(element, (split ? 0 : group.filesTop) + index * rowHeight, split ? 0 : headerHeight, (viewports[key] ?? initialViewport).height);
    measureViewport(key, element);
    applyPendingFocus();
  };

  const moveFocus = (groupIndex: number, index: number, direction: -1 | 1) => {
    const group = layout[groupIndex];
    const next = index + direction;
    if (next >= 0 && next < group.files.length) {
      focusRow(group, next);
      return;
    }
    for (let candidate = groupIndex + direction; candidate >= 0 && candidate < layout.length; candidate += direction) {
      const adjacent = layout[candidate];
      if (!adjacent.expanded) continue;
      focusRow(adjacent, direction > 0 ? 0 : adjacent.files.length - 1);
      return;
    }
  };

  const toggleGroup = ({ section, expanded, filesTop, files }: GroupLayout) => {
    const element = viewportRef.current;
    const headerTop = filesTop - headerHeight;
    if (!split && expanded && element && element.scrollTop > headerTop && element.scrollTop < filesTop + files.length * rowHeight) {
      element.scrollTop = headerTop;
      measureViewport('shared', element);
    }
    const setGroups = isFiltering ? setCollapsedMatches : setCollapsed;
    setGroups((previous) => ({ ...previous, [section]: expanded }));
  };

  return (
    <div
      className={`staging-change-list${split ? ' staging-change-list--split' : ''}`}
      role="region"
      aria-label={t('ui.stagingFileSections.changedFiles')}
      ref={viewportRef}
      style={{ ...listStyle, flexGrow: Math.max(1, Math.min(8, Math.ceil(nextHeaderTop / rowHeight))) }}
      onScroll={split ? undefined : (event) => measureViewport('shared', event.currentTarget)}
    >
      {layout.length > 0 && (
        <div className="staging-section-stack" style={split ? { height: availableHeight } : undefined}>
          {layout.map((group, groupIndex) => {
            const { section, expanded, files } = group;
            const listId = `${id}-${section}`;
            const total = status?.[section].length ?? files.length;
            const count =
              isFiltering && files.length !== total
                ? `${files.length.toLocaleString(locale)}/${total.toLocaleString(locale)}`
                : files.length.toLocaleString(locale);
            const Chevron = expanded ? ChevronDown : ChevronRight;
            const source = section === 'staged' ? 'staged' : 'unstaged';
            const viewport = viewports[split ? section : 'shared'] ?? initialViewport;
            const groupStyle = split
              ? {
                  flexBasis: headerHeight + (expanded ? rowHeight : 0),
                  flexGrow: expanded ? files.length : 0,
                  maxHeight: headerHeight + (expanded ? files.length * rowHeight : 0),
                }
              : undefined;
            return (
              <section className="staging-section" data-tutorial={`${section}-files`} key={section} aria-labelledby={`${listId}-heading`} style={groupStyle}>
                <div className="staging-section-header staging-change-header">
                  <button
                    id={`${listId}-heading`}
                    type="button"
                    className="staging-section-toggle"
                    aria-expanded={expanded}
                    aria-controls={listId}
                    onClick={() => toggleGroup(group)}
                  >
                    <Chevron size={14} aria-hidden="true" />
                    <span style={{ color: group.color }}>{group.label}</span>
                    <span
                      className="staging-count"
                      title={isFiltering ? t('ui.stagingFileSections.filesCountOfTotalFiles', { filesCount: files.length, total }) : undefined}
                    >
                      {count}
                    </span>
                  </button>
                  {!isFiltering && expanded && !!group.stats?.files && (
                    <span className="staging-stats-inline">
                      {t('ui.stagingFileSections.compactDiffStats', {
                        files: group.stats.files.toLocaleString(locale),
                        additions: group.stats.additions.toLocaleString(locale),
                        deletions: group.stats.deletions.toLocaleString(locale),
                      })}
                    </span>
                  )}
                  {expanded && (
                    <div className="staging-section-actions">
                      {group.actions.map((action) => (
                        <button
                          key={action.tutorial}
                          type="button"
                          data-tutorial={action.tutorial}
                          className={`staging-btn-sm${action.destructive ? ' danger' : ''}`}
                          disabled={fileOps.isMutating}
                          title={action.title}
                          aria-label={action.title}
                          onClick={action.run}
                        >
                          {action.text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div
                  className="staging-section-viewport"
                  id={listId}
                  hidden={!expanded}
                  ref={(element) => {
                    sectionViewportRefs.current[section] = element;
                  }}
                  onScroll={split ? (event) => measureViewport(section, event.currentTarget) : undefined}
                >
                  <div className="staging-section-list" style={{ height: files.length * rowHeight }}>
                    {expanded &&
                      mountedRowIndexes(files.length, split ? 0 : group.filesTop, viewport, focusedFile?.section === section ? focusedIndex : -1).map(
                        (index) => {
                          const file = files[index];
                          return (
                            <StagingFileRow
                              key={file.path}
                              entry={file}
                              section={section}
                              index={index}
                              style={{ top: index * rowHeight }}
                              fileOps={fileOps}
                              isSelected={selectedFile?.path === file.path && selectedFile.source === source}
                              onInspect={() => {
                                if (onSelectFileInspect) onSelectFileInspect(file.path, source);
                                else fileOps.showDiff(file.path, section === 'staged');
                              }}
                              onMoveFocus={(direction) => moveFocus(groupIndex, index, direction)}
                              onFocusChange={(focused) =>
                                setFocusedFile((previous) => {
                                  const sameFile = previous?.section === section && previous.path === file.path;
                                  if (focused) return sameFile ? previous : { section, path: file.path };
                                  return sameFile ? null : previous;
                                })
                              }
                            />
                          );
                        },
                      )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
