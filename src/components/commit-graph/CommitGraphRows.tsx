import { usePreloadIntent } from '@/data/usePreloadIntent';
import { getActiveResourceRepository } from '@/data/clientCache';
import { loadCommitOverview } from '@/data/commitDetails';
import type { CSSProperties, MouseEvent } from 'react';
import { Files } from 'lucide-react';
import type { CatalogTranslateFn } from '@/i18n';
import type { GitStatusDetailed } from '@/utils/gitParsing';
import type { GraphNode } from '@/utils/graphLayout';
import { getRefKind, resolveHighlightableBranchRef, sortRefs } from './commitGraphRefs';
import { ROW_HEIGHT } from './commitGraphConstants';
import type { WorkingTreeChangeSummary } from './commitGraphWorkingTree';
import { useCommitRowTooltip } from './useCommitRowTooltip';
import { CommitRowTooltip } from './CommitRowTooltip';

type CommitGraphRowStyle = CSSProperties & {
  '--branch-focus-color'?: string;
  '--commit-focus-color'?: string;
  '--latest-focus-color'?: string;
  '--path-highlight-color'?: string;
  '--selected-path-color'?: string;
};

type CommitGraphRowsProps = {
  graphWidth: number;
  workingTreeStatus: GitStatusDetailed | null;
  hasWorkingTreeChanges: boolean;
  isWorkingTreeSelected: boolean;
  workingTreeLabel: string;
  workingTreeCount: number;
  workingTreeSummary: WorkingTreeChangeSummary;
  topSpacerHeight: number;
  bottomSpacerHeight: number;
  visibleNodes: GraphNode[];
  selectedHash?: string | null;
  showSecondaryHistory: boolean;
  matchedHashSet: Set<string>;
  normalizedSearch: string;
  currentPathHashes: Set<string>;
  selectedPathHashes: Set<string>;
  hasAnyPathHighlight: boolean;
  currentPathColor: string;
  selectedPathColor: string;
  branchTipByRef: Map<string, GraphNode>;
  localBranchNames: ReadonlySet<string>;
  conflictingTags: ReadonlySet<string>;
  activeHighlightedBranch: string | null;
  selectedBranchTarget?: string;
  hasSelectedCommitFocus: boolean;
  headNode: GraphNode;
  reachableFromHead: Set<string>;
  hasPassiveHeadFocus: boolean;
  loadingMore: boolean;
  hasMoreCommits: boolean;
  onLoadMoreCommits: () => Promise<void> | void;
  onSelectCommit?: (hash: string | null) => void;
  onContextMenu: (event: MouseEvent<HTMLDivElement>, node: GraphNode) => void;
  onToggleBranchHighlight: (branchTarget: string) => void;
  onClearBranchHighlight: () => void;
  formatCommitDate: (dateStr: string) => string;
  t: CatalogTranslateFn;
  locale: string;
};

const getCommitRowClassName = (params: {
  isSelected: boolean;
  showSecondaryHistory: boolean;
  isSecondary: boolean;
  isOnCurrentPath: boolean;
  isOnSelectedPath: boolean;
  isLatestCommitFocus: boolean;
  isMutedByPathFocus: boolean;
  isHeadCommit: boolean;
}) =>
  [
    'commit-row',
    params.isSelected ? 'selected commit-click-focus' : '',
    params.showSecondaryHistory && params.isSecondary ? 'secondary-history' : '',
    params.isOnCurrentPath ? 'path-highlighted' : '',
    params.isOnSelectedPath ? 'selected-branch-path' : '',
    params.isLatestCommitFocus ? 'latest-focus' : '',
    params.isMutedByPathFocus ? 'path-muted' : '',
    params.isHeadCommit && params.isOnCurrentPath ? 'head-current' : '',
  ]
    .filter(Boolean)
    .join(' ');

export const CommitGraphRows = ({
  graphWidth,
  workingTreeStatus,
  hasWorkingTreeChanges,
  isWorkingTreeSelected,
  workingTreeLabel,
  workingTreeCount,
  workingTreeSummary,
  topSpacerHeight,
  bottomSpacerHeight,
  visibleNodes,
  selectedHash,
  showSecondaryHistory,
  matchedHashSet,
  normalizedSearch,
  currentPathHashes,
  selectedPathHashes,
  hasAnyPathHighlight,
  currentPathColor,
  selectedPathColor,
  branchTipByRef,
  localBranchNames,
  conflictingTags,
  activeHighlightedBranch,
  selectedBranchTarget,
  hasSelectedCommitFocus,
  headNode,
  reachableFromHead,
  hasPassiveHeadFocus,
  loadingMore,
  hasMoreCommits,
  onLoadMoreCommits,
  onSelectCommit,
  onContextMenu,
  onToggleBranchHighlight,
  onClearBranchHighlight,
  formatCommitDate,
  t,
  locale,
}: CommitGraphRowsProps) => {
  const intent = usePreloadIntent();
  const tooltip = useCommitRowTooltip(visibleNodes);
  return (
    <>
      {hasWorkingTreeChanges && workingTreeStatus && (
        <div
          className={`commit-row working-tree-row ${isWorkingTreeSelected ? 'selected' : ''}`}
          onClick={() => onSelectCommit?.(null)}
          style={{
            height: ROW_HEIGHT,
            paddingLeft: graphWidth,
            ...(isWorkingTreeSelected ? ({ '--commit-focus-color': 'var(--status-warning)' } satisfies CommitGraphRowStyle) : {}),
          }}
        >
          <div className="commit-info">
            <span className="commit-hash">{t('ui.commitGraphRows.workdir')}</span>
            <div className="commit-main">
              <div className="commit-refs">
                {workingTreeSummary.conflicts > 0 && (
                  <span className="branch-label working-tree">
                    {t('ui.counts.conflicts', { count: workingTreeSummary.conflicts, value: workingTreeSummary.conflicts.toLocaleString(locale) })}
                  </span>
                )}
                {workingTreeSummary.staged > 0 && (
                  <span className="branch-label tag">
                    {t('ui.counts.staged', { count: workingTreeSummary.staged, value: workingTreeSummary.staged.toLocaleString(locale) })}
                  </span>
                )}
                {workingTreeSummary.unstaged > 0 && (
                  <span className="branch-label working-tree">
                    {t('ui.counts.unstaged', { count: workingTreeSummary.unstaged, value: workingTreeSummary.unstaged.toLocaleString(locale) })}
                  </span>
                )}
                {workingTreeSummary.untracked > 0 && (
                  <span className="branch-label remote">
                    {t('ui.counts.untracked', { count: workingTreeSummary.untracked, value: workingTreeSummary.untracked.toLocaleString(locale) })}
                  </span>
                )}
              </div>
              <div className="commit-subject-row">
                <span className="commit-subject">{workingTreeLabel}</span>
                <span className="commit-meta">
                  <span className="commit-author">{t('generated.components.commit_graph.commitgraph.click_to_stage_commit_ed989f59')}</span>
                  <span className="commit-date">{workingTreeCount}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {topSpacerHeight > 0 && <div style={{ height: topSpacerHeight }} aria-hidden="true" />}
      {visibleNodes.map((node) => {
        const isSelected = selectedHash === node.commit.hash;
        const isSecondary = !reachableFromHead.has(node.commit.hash);
        const isSearchMatch = normalizedSearch ? matchedHashSet.has(node.commit.hash) : false;
        const isOnCurrentPath = currentPathHashes.has(node.commit.hash);
        const isOnSelectedPath = selectedPathHashes.has(node.commit.hash);
        const isHeadCommit = node.commit.refs.some((ref) => ref.startsWith('HEAD ->') || ref === 'HEAD');
        const resetsToDefaultFocus = node.commit.hash === headNode.commit.hash;
        const isLatestCommitFocus = hasPassiveHeadFocus && resetsToDefaultFocus;
        const isMutedByPathFocus = hasAnyPathHighlight && !isOnCurrentPath && !isOnSelectedPath && !isSelected;
        const stats = node.commit.stats;
        const statsLabel = stats
          ? t('generated.components.commit_graph.commitgraph.change_summary', {
              files: stats.files.toLocaleString(locale),
              additions: stats.additions.toLocaleString(locale),
              deletions: stats.deletions.toLocaleString(locale),
            })
          : t('generated.components.commit_graph.commitgraph.commit_statistics_are_loading_in_the_background_e5b6b683');
        const sortedRefs = sortRefs(node.commit.refs, localBranchNames);
        const rowStyle: CommitGraphRowStyle = {
          height: ROW_HEIGHT,
          paddingLeft: graphWidth,
          ...(isSearchMatch ? { boxShadow: 'inset 0 0 0 1px var(--accent-primary-strong)' } : {}),
          ...(isOnCurrentPath ? { '--path-highlight-color': currentPathColor } : {}),
          ...(isOnSelectedPath ? { '--selected-path-color': selectedPathColor } : {}),
          ...(isSelected ? { '--commit-focus-color': selectedPathColor } : {}),
          ...(isLatestCommitFocus ? { '--latest-focus-color': node.color } : {}),
        };
        const selectCommit = () => {
          tooltip.dismiss();
          if (!onSelectCommit) return;
          if (resetsToDefaultFocus) onClearBranchHighlight();
          onSelectCommit(node.commit.hash);
        };

        return (
          <div
            key={node.commit.hash}
            tabIndex={0}
            role="group"
            aria-label={node.commit.subject}
            aria-describedby={tooltip.target?.hash === node.commit.hash ? tooltip.id : undefined}
            onMouseEnter={(event) => {
              intent.hover(() => loadCommitOverview(getActiveResourceRepository(), node.commit.hash));
              tooltip.show(event.currentTarget, node.commit.hash);
            }}
            onMouseLeave={(event) => {
              intent.cancel();
              tooltip.leave(event.currentTarget);
            }}
            onFocus={(event) => {
              intent.focus(() => loadCommitOverview(getActiveResourceRepository(), node.commit.hash));
              tooltip.show(event.currentTarget, node.commit.hash, true);
            }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) tooltip.leave();
            }}
            onKeyDown={(event) => {
              if (
                event.target === event.currentTarget &&
                !event.ctrlKey &&
                !event.altKey &&
                !event.metaKey &&
                (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))
              ) {
                event.preventDefault();
                event.stopPropagation();
                const bounds = event.currentTarget.getBoundingClientRect();
                event.currentTarget.dispatchEvent(
                  new window.MouseEvent('contextmenu', {
                    bubbles: true,
                    cancelable: true,
                    clientX: bounds.left + Math.min(20, bounds.width / 2),
                    clientY: bounds.top + bounds.height / 2,
                  }),
                );
                return;
              }
              if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                event.preventDefault();
                selectCommit();
              }
            }}
            className={getCommitRowClassName({
              isSelected,
              showSecondaryHistory,
              isSecondary,
              isOnCurrentPath,
              isOnSelectedPath,
              isLatestCommitFocus,
              isMutedByPathFocus,
              isHeadCommit,
            })}
            onClick={selectCommit}
            onContextMenu={(event) => {
              tooltip.dismiss();
              onContextMenu(event, node);
            }}
            style={rowStyle}
            data-commit-hash={node.commit.hash}
            data-commit-head={isHeadCommit || undefined}
            data-commit-parents={node.commit.parentHashes.join(' ')}
            data-selected={isSelected || undefined}
            data-search-match={isSearchMatch || undefined}
          >
            <div className="commit-info">
              <span className="commit-hash">{node.commit.abbrevHash}</span>
              <div className="commit-main">
                {sortedRefs.length > 0 && (
                  <div className="commit-refs">
                    {sortedRefs.map((ref, index) => {
                      const branchTarget = resolveHighlightableBranchRef(ref);
                      const hasTagConflict = ref.startsWith('tag:') && conflictingTags.has(ref.slice('tag:'.length).trim());
                      const isActiveBranchRef = Boolean(
                        branchTarget && (hasSelectedCommitFocus ? selectedBranchTarget === branchTarget : activeHighlightedBranch === branchTarget),
                      );
                      const branchFocusColor = branchTarget ? (branchTipByRef.get(branchTarget)?.color ?? 'var(--text-accent)') : 'var(--text-accent)';

                      if (!branchTarget) {
                        return (
                          <span
                            key={index}
                            className={`branch-label ${getRefKind(ref, localBranchNames)}${hasTagConflict ? ' tag-conflict' : ''}`}
                            title={hasTagConflict ? t('ui.commitGraphRows.tagKonfliktLokalerUndRemoteTagZeigen') : undefined}
                          >
                            {ref}
                          </span>
                        );
                      }

                      return (
                        <button
                          key={index}
                          type="button"
                          className={`branch-label ${getRefKind(ref, localBranchNames)} branch-toggle ${isActiveBranchRef ? 'active' : ''}`}
                          aria-describedby={tooltip.target?.hash === node.commit.hash ? tooltip.id : undefined}
                          onClick={(event) => {
                            event.stopPropagation();
                            onToggleBranchHighlight(branchTarget);
                          }}
                          style={isActiveBranchRef ? ({ '--branch-focus-color': branchFocusColor } as CommitGraphRowStyle) : undefined}
                          title={t('generated.components.commit_graph.commitgraph.highlight_branch_path_d8128078')}
                        >
                          {ref}
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="commit-subject-row">
                  <span className="commit-subject">{node.commit.subject}</span>
                  <span className="commit-meta">
                    <span className="commit-author">{node.commit.author}</span>
                    <span className="commit-stats" role="img" aria-label={statsLabel} title={statsLabel}>
                      {stats ? (
                        <>
                          <span className="commit-stats-files" aria-hidden="true">
                            <Files size={12} />
                            <span className="commit-stats-value">{stats.files.toLocaleString(locale)}</span>
                          </span>
                          <span className="commit-stats-value commit-stats-additions" data-empty={stats.additions === 0} aria-hidden="true">
                            +{stats.additions.toLocaleString(locale)}
                          </span>
                          <span className="commit-stats-value commit-stats-deletions" data-empty={stats.deletions === 0} aria-hidden="true">
                            −{stats.deletions.toLocaleString(locale)}
                          </span>
                        </>
                      ) : (
                        <span className="commit-stats-loading" aria-hidden="true">
                          …
                        </span>
                      )}
                    </span>
                    <span className="commit-date">{formatCommitDate(node.commit.date)}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {tooltip.target && (
        <CommitRowTooltip
          id={tooltip.id}
          anchor={tooltip.target.anchor}
          commit={tooltip.target.node.commit}
          refs={sortRefs(tooltip.target.node.commit.refs, localBranchNames)}
          onMouseEnter={tooltip.keepOpen}
          onMouseLeave={() => tooltip.leave(tooltip.target?.anchor)}
        />
      )}
      {bottomSpacerHeight > 0 && <div style={{ height: bottomSpacerHeight }} aria-hidden="true" />}
      {(loadingMore || hasMoreCommits) && (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 18px', paddingLeft: graphWidth }}>
          <button
            type="button"
            onClick={() => onLoadMoreCommits()}
            disabled={loadingMore}
            className="commit-graph-load-more"
            style={{
              cursor: loadingMore ? 'default' : 'pointer',
              opacity: loadingMore ? 0.7 : 1,
            }}
          >
            {loadingMore ? t('ui.commitGraphRows.ladeWeitereCommits') : t('ui.commitGraphRows.mehrLaden')}
          </button>
        </div>
      )}
    </>
  );
};
