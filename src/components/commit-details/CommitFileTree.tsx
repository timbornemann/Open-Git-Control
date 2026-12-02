import { useMemo, useState } from 'react';
import { FileCode, FileEdit, FileMinus, FilePlus, Folder, FolderOpen } from 'lucide-react';
import { VirtualList } from '@/components/VirtualList';
import { useI18n } from '@/i18n';
import type { CommitFileDetail } from '@/utils/gitParsing';
import { buildCommitFileTree, commitFileTreeRows } from './commitFileTreeRows';
import '@/styles/working-directory-tree.css';
import './commitFileTree.css';

type Props = {
  repoPath: string | null;
  files: readonly CommitFileDetail[];
  collapsedPaths: ReadonlySet<string>;
  onToggleDirectory: (path: string) => void;
  onSelectFile: (file: CommitFileDetail) => void;
  selectedFilePath?: string | null;
  revealFilePath?: string | null;
};

export function CommitFileTree({ repoPath, files, collapsedPaths, onToggleDirectory, onSelectFile, selectedFilePath, revealFilePath }: Props) {
  const { t, locale } = useI18n();
  const nodes = useMemo(() => buildCommitFileTree(files), [files]);
  const rows = useMemo(() => commitFileTreeRows(nodes, collapsedPaths), [nodes, collapsedPaths]);
  const [focusRequest, setFocusRequest] = useState<{ index: number; id: number }>();
  const statusNames: Record<string, string> = {
    A: t('ui.commitFileTree.added'),
    D: t('ui.commitFileTree.deleted'),
    M: t('ui.commitFileTree.modified'),
    R: t('ui.commitFileTree.renamed'),
    C: t('ui.commitFileTree.copied'),
    T: t('ui.commitFileTree.fileTypeChanged'),
  };

  return (
    <div className="working-directory-tree commit-file-tree commit-details-file-list" role="group" aria-label={t('ui.commitFileTree.changedFiles')}>
      <div className="working-tree-root" title={t('ui.commitFileTree.onlyFilesChangedInThisCommit')}>
        <FolderOpen className="working-tree-root__icon" size={16} strokeWidth={1.8} aria-hidden="true" />
        <span className="working-tree-root__label">{repoPath?.split(/[\\/]/).filter(Boolean).at(-1) || t('ui.commitFileTree.repository')}/</span>
        <span
          className="commit-file-tree__count"
          aria-label={t('ui.commitFileTree.filesCountChangedFiles', { count: files.length, value: files.length.toLocaleString(locale) })}
        >
          {files.length.toLocaleString(locale)}
        </span>
      </div>
      <VirtualList
        className="working-tree-list"
        items={rows}
        rowHeight={25}
        fillAvailableHeight
        overscan={10}
        focusRequest={focusRequest}
        scrollRequest={
          revealFilePath ? { index: rows.findIndex(({ node }) => node.kind === 'file' && node.path === revealFilePath), id: revealFilePath } : undefined
        }
        getKey={({ node }) => node.key}
        renderItem={({ node, isLast, ancestorIsLast }, index) => {
          const open = node.kind === 'directory' && !collapsedPaths.has(node.path);
          const selected = node.kind === 'file' && node.path === selectedFilePath;
          const status = node.kind === 'file' ? node.file.status[0] : '';
          const StatusIcon = status === 'A' ? FilePlus : status === 'D' ? FileMinus : status === 'M' ? FileEdit : FileCode;
          const statusColor = status === 'A' ? 'success' : status === 'D' ? 'danger' : status === 'M' ? 'warning' : 'untracked';
          const title = node.kind === 'file' && node.file.oldPath ? `${node.file.oldPath} → ${node.path}` : node.path;
          return (
            <button
              type="button"
              className={`working-tree-row${selected ? ' working-tree-row--selected' : ''}`}
              data-node-key={node.key}
              data-commit-file={node.kind === 'file' ? node.path : undefined}
              data-file-status={node.kind === 'file' ? node.file.status : undefined}
              title={title}
              aria-label={
                node.kind === 'directory'
                  ? node.path
                  : t('ui.commitFileTree.fileStatus', { title, status: statusNames[status] || t('ui.commitFileTree.changed') })
              }
              aria-expanded={node.kind === 'directory' ? open : undefined}
              aria-current={selected ? 'true' : undefined}
              onClick={() => (node.kind === 'directory' ? onToggleDirectory(node.path) : onSelectFile(node.file))}
              onKeyDown={(event) => {
                if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
                const nextIndex = index + (event.shiftKey ? -1 : 1);
                if (nextIndex < 0 || nextIndex >= rows.length) return;
                event.preventDefault();
                setFocusRequest((previous) => ({ index: nextIndex, id: (previous?.id ?? 0) + 1 }));
              }}
            >
              <span className="working-tree-row__guide" aria-hidden="true">
                {ancestorIsLast.map((last, ancestorIndex) => (
                  <span key={ancestorIndex}>{last ? '    ' : '│   '}</span>
                ))}
                {isLast ? '└──' : '├──'}
              </span>
              {node.kind === 'directory' ? (
                open ? (
                  <FolderOpen className="working-tree-row__icon working-tree-row__icon--directory" size={15} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Folder className="working-tree-row__icon working-tree-row__icon--directory" size={15} strokeWidth={1.8} aria-hidden="true" />
                )
              ) : (
                <StatusIcon className="working-tree-row__icon" size={15} strokeWidth={1.8} color={`var(--status-${statusColor})`} aria-hidden="true" />
              )}
              <span className="working-tree-row__label">{node.name}</span>
            </button>
          );
        }}
      />
    </div>
  );
}
