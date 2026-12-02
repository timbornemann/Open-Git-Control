import { useSourceText } from '@/hooks/useSourceText';
import { usePreloadIntent } from '@/data/usePreloadIntent';
import { peekResource } from '@/data/clientCache';
import { readCurrentResource } from '@/data/readCurrentResource';
import type { IpcResult } from '@/types/ipc';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { File, Folder, FolderOpen, MoreHorizontal, Search, X } from 'lucide-react';
import { useUIContext } from '@/contexts/AppStateContext';
import { useAppToastSetter } from '@/hooks/useAppToast';
import { useOpenRepositoryPath } from '@/hooks/useOpenRepositoryPath';
import { gitClient } from '@/services/gitClient';
import type { WorkingDirectoryEntryDto } from '@/shared/ipc/contracts/git';
import { getAvailableWorkingDirectoryCopyPath } from '@/utils/workingDirectoryCopyName';
import { WorkingDirectoryFileInfoDialog } from './WorkingDirectoryFileInfoDialog';
import { WorkingDirectorySearchPanel } from './WorkingDirectorySearchPanel';
import { createWorkingDirectoryToolActions } from './workingDirectoryToolActions';
import { basename, getTopLevelEntries, isEntryName, isSameOrDescendantPath } from './workingDirectoryToolTransforms';
import { WorkingDirectoryContextMenu } from './WorkingDirectoryContextMenu';
import { useWorkingDirectoryMenuPlacement } from './useWorkingDirectoryMenuPlacement';
import { VirtualList } from '@/components/VirtualList';
import { workingDirectoryRows, type WorkingDirectoryRow } from './workingDirectoryRows';
import '@/styles/working-directory-tree.css';

type ClipboardEntry = { path: string; kind: WorkingDirectoryEntryDto['kind']; cut: boolean } | null;
type ContextMenu = { entry: WorkingDirectoryEntryDto; entries: WorkingDirectoryEntryDto[]; x: number; y: number };

type Props = {
  repoPath: string | null;
  refreshTrigger: number;
  expandedPaths: Set<string>;
  onExpandedPathsChange: React.Dispatch<React.SetStateAction<Set<string>>>;
  onOpenFile: (path: string) => void;
  activeFilePath?: string | null;
  onEntryInvalidated?: (path: string) => void;
  onRepoChanged: () => void;
};

const WorkingDirectorySearchToggle: React.FC<{ visible: boolean; open: boolean; onToggle: () => void }> = ({ visible, open, onToggle }) => {
  const uiText = useSourceText();
  if (!visible) return null;
  return (
    <button
      type="button"
      className={open ? 'working-tree-root__search working-tree-root__search--active' : 'working-tree-root__search'}
      aria-label={open ? uiText('Close working directory search') : uiText('Search working directory')}
      data-tutorial="file-search-toggle"
      aria-pressed={open}
      title={open ? uiText('Close search') : uiText('Search files')}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {open ? <X size={14} /> : <Search size={14} />}
    </button>
  );
};

const WorkingDirectoryTreeContent: React.FC<{
  searchOpen: boolean;
  repoPath: string | null;
  renderTree: () => React.ReactNode;
  onOpenFile: (path: string) => void;
  onFilesChanged: (paths: string[]) => Promise<void>;
  activeFilePath: string | null;
}> = ({ searchOpen, repoPath, renderTree, onOpenFile, onFilesChanged, activeFilePath }) => {
  if (searchOpen && repoPath) {
    return <WorkingDirectorySearchPanel repoPath={repoPath} onOpenFile={onOpenFile} onFilesChanged={onFilesChanged} activeFilePath={activeFilePath} />;
  }
  return <>{renderTree()}</>;
};

export const WorkingDirectoryTree: React.FC<Props> = ({
  repoPath,
  refreshTrigger,
  expandedPaths,
  onExpandedPathsChange,
  onOpenFile,
  activeFilePath = null,
  onEntryInvalidated = () => {},
  onRepoChanged,
}) => {
  const uiText = useSourceText();
  const { setConfirmDialog, setInputDialog } = useUIContext();
  const setToast = useAppToastSetter();
  const openRepositoryPath = useOpenRepositoryPath();
  const intent = usePreloadIntent();
  const cachedRoot = useCallback((): Record<string, WorkingDirectoryEntryDto[]> => {
    const result = peekResource<IpcResult<WorkingDirectoryEntryDto[]>>('git', 'listWorkingDirectory', [repoPath, '']);
    return result?.success ? { '': result.data } : {};
  }, [repoPath]);
  const [entriesByParent, setEntriesByParent] = useState<Record<string, WorkingDirectoryEntryDto[]>>(cachedRoot);
  const [loadingDirectories, setLoadingDirectories] = useState<Set<string>>(() => new Set());
  const [clipboard, setClipboard] = useState<ClipboardEntry>(null);
  const [context, setContext] = useState<ContextMenu | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const contextPlacement = useWorkingDirectoryMenuPlacement(context, contextMenuRef);
  const [fileInfoPath, setFileInfoPath] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const activeRepoPathRef = useRef(repoPath);
  const directoryReadGenerationRef = useRef(0);
  const loadedDirectoryPathsRef = useRef(new Set<string>());
  const initializedRepoPathRef = useRef<string | null>(null);
  const expandedPathsRef = useRef(expandedPaths);
  const selectionAnchorPathRef = useRef<string | null>(null);
  activeRepoPathRef.current = repoPath;
  expandedPathsRef.current = expandedPaths;
  useLayoutEffect(() => {
    const generation = directoryReadGenerationRef.current + 1;
    directoryReadGenerationRef.current = generation;
    return () => {
      directoryReadGenerationRef.current = generation + 1;
    };
  }, [repoPath]);
  const clearSelectedPaths = useCallback((paths: string[]) => {
    if (paths.length === 0) return;
    setSelectedPaths((current) => {
      const next = new Set([...current].filter((candidatePath) => !paths.some((path) => isSameOrDescendantPath(candidatePath, path))));
      return next.size === current.size ? current : next;
    });
    if (selectionAnchorPathRef.current && paths.some((path) => isSameOrDescendantPath(selectionAnchorPathRef.current!, path))) {
      selectionAnchorPathRef.current = null;
    }
  }, []);
  const removeDirectoryFromTreeCache = useCallback(
    (directoryPath: string) => {
      const isRemovedDirectory = (candidatePath: string) => isSameOrDescendantPath(candidatePath, directoryPath);
      loadedDirectoryPathsRef.current = new Set([...loadedDirectoryPathsRef.current].filter((loadedPath) => !isRemovedDirectory(loadedPath)));
      onExpandedPathsChange((current) => new Set([...current].filter((expandedPath) => !isRemovedDirectory(expandedPath))));
      clearSelectedPaths([directoryPath]);
    },
    [clearSelectedPaths, onExpandedPathsChange],
  );
  const loadDirectory = useCallback(
    async (parentPath = '', options?: { silent?: boolean }): Promise<WorkingDirectoryEntryDto[]> => {
      if (!repoPath || !gitClient.isAvailable()) return [];
      const repoAtStart = repoPath;
      const generation = directoryReadGenerationRef.current;
      const isCurrent = () => generation === directoryReadGenerationRef.current && activeRepoPathRef.current === repoAtStart;
      setLoadingDirectories((current) => new Set(current).add(parentPath));
      try {
        const result = await readCurrentResource(() => gitClient.listWorkingDirectory(repoAtStart, parentPath), isCurrent);
        if (!result || !isCurrent()) return [];
        if (!result.success) {
          if (parentPath && /\bENOENT\b/.test(result.error || '')) {
            removeDirectoryFromTreeCache(parentPath);
            return [];
          }
          loadedDirectoryPathsRef.current.delete(parentPath);
          if (!options?.silent) setToast({ msg: result.error || uiText('Could not load working directory.'), isError: true });
          return [];
        }
        const entries = result.data || [];
        loadedDirectoryPathsRef.current.add(parentPath);
        setEntriesByParent((current) => ({ ...current, [parentPath]: entries }));
        return entries;
      } catch (error) {
        if (!isCurrent()) return [];
        loadedDirectoryPathsRef.current.delete(parentPath);
        if (!options?.silent) setToast({ msg: error instanceof Error ? error.message : uiText('Could not load working directory.'), isError: true });
        return [];
      } finally {
        if (isCurrent())
          setLoadingDirectories((current) => {
            const next = new Set(current);
            next.delete(parentPath);
            return next;
          });
      }
    },
    [removeDirectoryFromTreeCache, repoPath, setToast, uiText],
  );

  const refreshLoadedDirectories = useCallback(async () => {
    const paths = new Set(loadedDirectoryPathsRef.current);
    // Always include root so a transient initial failure recovers on refresh.
    paths.add('');
    await Promise.all([...paths].map((parentPath) => loadDirectory(parentPath)));
  }, [loadDirectory]);

  useLayoutEffect(() => {
    if (initializedRepoPathRef.current !== repoPath) {
      // A null ref means a fresh mount rather than a repo switch. The tree can be
      // unmounted (e.g. when a commit or file inspector takes over) while the
      // expanded-path set lives on in the parent, so on remount our local entry
      // cache is empty yet folders are still marked open. Re-hydrate every
      // expanded directory so open folders show their children immediately
      // instead of appearing open-but-empty until the user clicks them twice.
      const isFreshMount = initializedRepoPathRef.current === null;
      initializedRepoPathRef.current = repoPath;
      loadedDirectoryPathsRef.current.clear();
      setEntriesByParent(cachedRoot());
      setLoadingDirectories(new Set());
      setClipboard(null);
      setContext(null);
      setFileInfoPath(null);
      setSearchOpen(false);
      setSelectedPaths(new Set());
      setFocusRequest(undefined);
      selectionAnchorPathRef.current = null;
      if (repoPath) {
        void loadDirectory('');
        if (isFreshMount) {
          for (const expandedPath of expandedPathsRef.current) {
            if (expandedPath) void loadDirectory(expandedPath, { silent: true });
          }
        }
      }
      return;
    }
    if (repoPath) void refreshLoadedDirectories();
  }, [loadDirectory, refreshLoadedDirectories, refreshTrigger, repoPath, cachedRoot]);

  useEffect(() => {
    const close = () => setContext(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, []);

  const runMutation = async (
    action: () => Promise<{ success: boolean; error?: string }>,
    removedDirectories: string[] = [],
    invalidatedEntries: string[] = [],
  ) => {
    const result = await action();
    if (!result.success) {
      setToast({ msg: result.error || uiText('File operation failed.'), isError: true });
      return false;
    }
    invalidatedEntries.forEach((entryPath) => {
      onEntryInvalidated(entryPath);
      clearSelectedPaths([entryPath]);
    });
    removedDirectories.forEach(removeDirectoryFromTreeCache);
    await refreshLoadedDirectories();
    onRepoChanged();
    return true;
  };
  const pasteInto = async (folder: string) => {
    if (!clipboard || !repoPath) return;
    const targetPath = folder ? `${folder}/${basename(clipboard.path)}` : basename(clipboard.path);
    if (clipboard.cut && clipboard.path === targetPath) {
      setClipboard(null);
      return;
    }
    const execute = async (destinationPath: string, overwrite: boolean) =>
      runMutation(
        () =>
          clipboard.cut
            ? gitClient.moveWorkingDirectoryEntry(clipboard.path, destinationPath, overwrite, repoPath)
            : gitClient.copyWorkingDirectoryEntry(clipboard.path, destinationPath, overwrite, repoPath),
        clipboard.cut && clipboard.kind === 'directory' ? [clipboard.path] : [],
        [destinationPath, ...(clipboard.cut ? [clipboard.path] : [])],
      );
    const destinationEntries = entriesByParent[folder] || (await loadDirectory(folder));
    const exists = destinationEntries.some((entry) => entry.path === targetPath);
    if (exists) {
      const copyTargetPath = getAvailableWorkingDirectoryCopyPath(
        targetPath,
        clipboard.kind,
        destinationEntries.map((entry) => entry.path),
      );
      setConfirmDialog({
        variant: 'danger',
        title: uiText('Replace existing entry?'),
        message: uiText('"{0}" already exists.', targetPath),
        contextItems: [{ label: uiText('Target'), value: targetPath }],
        irreversible: true,
        consequences: clipboard.cut
          ? uiText('The existing file or folder will be replaced.')
          : uiText('Replace the existing entry, or create a separately named copy instead.'),
        confirmLabel: uiText('Replace'),
        onConfirm: async () => {
          if ((await execute(targetPath, true)) && clipboard.cut) setClipboard(null);
        },
        ...(clipboard.cut
          ? {}
          : {
              secondaryActionLabel: uiText('Keep both'),
              secondaryActionVariant: 'default' as const,
              onSecondaryAction: async () => {
                await execute(copyTargetPath, false);
              },
            }),
      });
    } else
      void execute(targetPath, false).then((ok) => {
        if (ok && clipboard.cut) setClipboard(null);
      });
  };
  const rename = (entry: WorkingDirectoryEntryDto) =>
    setInputDialog({
      title: uiText('Rename'),
      message: uiText('Rename {0}', entry.name),
      fields: [{ id: 'name', label: uiText('Name'), defaultValue: entry.name, required: true }],
      contextItems: [{ label: uiText('Path'), value: entry.path }],
      irreversible: false,
      consequences: uiText('The repository working tree will change.'),
      confirmLabel: uiText('Rename'),
      onSubmit: async (values) => {
        const parent = entry.path.includes('/') ? entry.path.slice(0, entry.path.lastIndexOf('/')) : '';
        const target = parent ? `${parent}/${values.name}` : values.name;
        const exists = (entriesByParent[parent] || []).some((item) => item.path === target);
        if (exists) {
          setToast({ msg: uiText('A file or folder with that name already exists.'), isError: true });
          return;
        }
        await runMutation(() => gitClient.moveWorkingDirectoryEntry(entry.path, target, false, repoPath!), entry.kind === 'directory' ? [entry.path] : [], [
          entry.path,
        ]);
      },
    });
  const remove = (entries: WorkingDirectoryEntryDto[]) => {
    const targets = getTopLevelEntries(entries);
    const isBatch = targets.length > 1;
    setConfirmDialog({
      variant: 'danger',
      title: isBatch ? uiText('Delete {0} entries permanently?', targets.length) : uiText('Delete permanently?'),
      message: isBatch
        ? uiText('Delete {0} selected entries from the working directory?', targets.length)
        : uiText('Delete "{0}" from the working directory?', targets[0].name),
      contextItems: isBatch ? [{ label: uiText('Selected entries'), value: String(targets.length) }] : [{ label: uiText('Path'), value: targets[0].path }],
      irreversible: true,
      consequences: isBatch
        ? uiText('All selected files and folders will be deleted. Files inside selected folders are included.')
        : targets[0].kind === 'directory'
          ? uiText('All files inside this folder will be deleted.')
          : uiText('This file will be deleted.'),
      confirmLabel: isBatch ? uiText('Delete selected') : uiText('Delete'),
      onConfirm: async () => {
        await runMutation(
          async () => {
            for (const entry of targets) {
              const result = await gitClient.deleteWorkingDirectoryEntry(entry.path, repoPath!);
              if (!result.success) return result;
            }
            return { success: true };
          },
          targets.filter((entry) => entry.kind === 'directory').map((entry) => entry.path),
          targets.map((entry) => entry.path),
        );
      },
    });
  };
  const toolActions = createWorkingDirectoryToolActions({
    uiText,
    repoPath: repoPath || '',
    setConfirmDialog,
    setInputDialog,
    setToast,
    runMutation,
    loadDirectory,
  });
  const rows = useMemo(() => workingDirectoryRows(entriesByParent, expandedPaths), [entriesByParent, expandedPaths]);
  const visibleEntries = useMemo(() => rows.map((row) => row.entry), [rows]);
  const [focusRequest, setFocusRequest] = useState<{ index: number; id: number }>();
  const selectEntry = (entry: WorkingDirectoryEntryDto, event: React.MouseEvent<HTMLButtonElement>) => {
    const additive = event.ctrlKey || event.metaKey;
    const anchorPath = selectionAnchorPathRef.current;
    if (event.shiftKey && anchorPath) {
      const anchorIndex = visibleEntries.findIndex((visibleEntry) => visibleEntry.path === anchorPath);
      const entryIndex = visibleEntries.findIndex((visibleEntry) => visibleEntry.path === entry.path);
      if (anchorIndex >= 0 && entryIndex >= 0) {
        const rangePaths = visibleEntries
          .slice(Math.min(anchorIndex, entryIndex), Math.max(anchorIndex, entryIndex) + 1)
          .map((visibleEntry) => visibleEntry.path);
        setSelectedPaths((current) => (additive ? new Set([...current, ...rangePaths]) : new Set(rangePaths)));
        return;
      }
    }
    setSelectedPaths((current) => {
      if (!additive) return new Set([entry.path]);
      const next = new Set(current);
      next.has(entry.path) ? next.delete(entry.path) : next.add(entry.path);
      return next;
    });
    selectionAnchorPathRef.current = entry.path;
  };
  const openContextMenu = (entry: WorkingDirectoryEntryDto, event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    const selectedEntries = visibleEntries.filter((visibleEntry) => selectedPaths.has(visibleEntry.path));
    const entries = selectedPaths.has(entry.path) && selectedEntries.length > 1 ? selectedEntries : [entry];
    if (entries.length === 1 && entries[0].path === entry.path && !selectedPaths.has(entry.path)) {
      setSelectedPaths(new Set([entry.path]));
      selectionAnchorPathRef.current = entry.path;
    }
    setContext({ entry, entries, x: event.clientX, y: event.clientY });
  };
  const createEntry = (folder: string, kind: 'file' | 'folder') =>
    setInputDialog({
      title: kind === 'file' ? uiText('Add file') : uiText('Add folder'),
      message: folder
        ? uiText('Create a new {0} in "{1}".', uiText(kind === 'file' ? 'file' : 'folder'), folder)
        : uiText('Create a new {0} in the repository root.', uiText(kind === 'file' ? 'file' : 'folder')),
      fields: [
        {
          id: 'name',
          label: kind === 'file' ? uiText('File name') : uiText('Folder name'),
          helperText: kind === 'file' ? uiText('Include the file extension, for example "notes.md".') : uiText('Enter a single folder name.'),
          required: true,
          validate: (value) => (isEntryName(value) ? null : uiText('Enter a {0} name, not a path.', uiText(kind === 'file' ? 'file' : 'folder'))),
        },
      ],
      contextItems: [{ label: uiText('Folder'), value: folder || uiText('Repository root') }],
      irreversible: false,
      consequences:
        kind === 'file' ? uiText('An empty file will be added to the working directory.') : uiText('A folder will be added to the working directory.'),
      confirmLabel: kind === 'file' ? uiText('Add file') : uiText('Add folder'),
      onSubmit: async (values) => {
        const name = values.name ?? '';
        if (!isEntryName(name)) {
          setToast({ msg: uiText('Enter a {0} name, not a path.', uiText(kind === 'file' ? 'file' : 'folder')), isError: true });
          return;
        }
        const targetPath = folder ? `${folder}/${name}` : name;
        const exists = (entriesByParent[folder] || []).some((entry) => entry.path === targetPath);
        if (exists) {
          setToast({ msg: uiText('A file or folder with that name already exists.'), isError: true });
          return;
        }
        await runMutation(() =>
          kind === 'file' ? gitClient.createWorkingDirectoryFile(targetPath, repoPath!) : gitClient.createWorkingDirectoryFolder(targetPath, repoPath!),
        );
      },
    });
  const renderRow = ({ entry, isLast, ancestorIsLast }: WorkingDirectoryRow, index: number): React.ReactNode => {
    const open = expandedPaths.has(entry.path);
    const loading = loadingDirectories.has(entry.path);
    return (
      <button
        data-file-path={entry.path}
        aria-expanded={entry.kind === 'directory' ? open : undefined}
        type="button"
        onKeyDown={(event) => {
          if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault();
            const bounds = event.currentTarget.getBoundingClientRect();
            event.currentTarget.dispatchEvent(
              new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: bounds.left + 12, clientY: bounds.top + bounds.height / 2 }),
            );
            return;
          }
          if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey) return;
          const nextIndex = index + (event.shiftKey ? -1 : 1);
          if (nextIndex < 0 || nextIndex >= rows.length) return;
          event.preventDefault();
          setFocusRequest((previous) => ({ index: nextIndex, id: (previous?.id ?? 0) + 1 }));
        }}
        onMouseEnter={() =>
          intent.hover(() =>
            entry.kind === 'directory' ? gitClient.listWorkingDirectory(repoPath!, entry.path) : gitClient.getWorkingDirectoryPreview(entry.path, repoPath!),
          )
        }
        onMouseLeave={intent.cancel}
        onFocus={() =>
          intent.focus(() =>
            entry.kind === 'directory' ? gitClient.listWorkingDirectory(repoPath!, entry.path) : gitClient.getWorkingDirectoryPreview(entry.path, repoPath!),
          )
        }
        className={`working-tree-row${selectedPaths.has(entry.path) ? ' working-tree-row--selected' : ''}${activeFilePath === entry.path ? ' working-tree-row--active' : ''}${context?.entry.path === entry.path ? ' working-tree-row--context' : ''}`}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey || event.shiftKey) {
            selectEntry(entry, event);
            return;
          }
          setSelectedPaths(new Set([entry.path]));
          selectionAnchorPathRef.current = entry.path;
          if (entry.kind !== 'directory') {
            onOpenFile(entry.path);
            return;
          }
          if (!open && !loadedDirectoryPathsRef.current.has(entry.path)) void loadDirectory(entry.path);
          onExpandedPathsChange((current) => {
            const next = new Set(current);
            open ? next.delete(entry.path) : next.add(entry.path);
            return next;
          });
        }}
        onContextMenu={(event) => openContextMenu(entry, event)}
      >
        <span className="working-tree-row__guide" aria-hidden>
          {ancestorIsLast.map((ancestorLast, ancestorIndex) => (
            <span key={ancestorIndex}>{ancestorLast ? '    ' : '│   '}</span>
          ))}
          {isLast ? '└──' : '├──'}
        </span>
        {entry.kind === 'directory' ? (
          open ? (
            <FolderOpen className="working-tree-row__icon working-tree-row__icon--directory" size={15} strokeWidth={1.8} />
          ) : (
            <Folder className="working-tree-row__icon working-tree-row__icon--directory" size={15} strokeWidth={1.8} />
          )
        ) : (
          <File className="working-tree-row__icon working-tree-row__icon--file" size={15} strokeWidth={1.8} />
        )}
        <span className="working-tree-row__label">{entry.name}</span>
        {loading && <span className="working-tree-row__loading">…</span>}
      </button>
    );
  };
  const targetFolder =
    context?.entry.kind === 'directory'
      ? context.entry.path
      : context?.entry.path.includes('/')
        ? context.entry.path.slice(0, context.entry.path.lastIndexOf('/'))
        : '';
  const handleSearchFilesChanged = async (paths: string[]) => {
    paths.forEach((entryPath) => {
      onEntryInvalidated(entryPath);
      clearSelectedPaths([entryPath]);
    });
    await refreshLoadedDirectories();
    onRepoChanged();
  };
  return (
    <div className="working-directory-tree">
      <div
        className={`working-tree-root${context?.entry.path === '' ? ' working-tree-root--context' : ''}`}
        onContextMenu={(event) => {
          event.preventDefault();
          const entry = { path: '', name: uiText('Repository'), kind: 'directory' } as const;
          setContext({ entry, entries: [entry], x: event.clientX, y: event.clientY });
        }}
      >
        <FolderOpen className="working-tree-root__icon" size={16} strokeWidth={1.8} />
        <span className="working-tree-root__label">{repoPath ? `${basename(repoPath)}/` : uiText('Repository/')}</span>
        {repoPath && (
          <button
            type="button"
            className="working-tree-root__search"
            data-tree-action="root-menu"
            aria-label={uiText('File actions')}
            title={uiText('File actions')}
            aria-haspopup="menu"
            onClick={(event) => {
              event.stopPropagation();
              const bounds = event.currentTarget.getBoundingClientRect();
              const entry = { path: '', name: uiText('Repository'), kind: 'directory' } as const;
              setContext({ entry, entries: [entry], x: bounds.left, y: bounds.bottom });
            }}
          >
            <MoreHorizontal size={14} aria-hidden="true" />
          </button>
        )}
        <WorkingDirectorySearchToggle
          visible={Boolean(repoPath)}
          open={searchOpen}
          onToggle={() => {
            setContext(null);
            setSearchOpen((current) => !current);
          }}
        />
      </div>
      <WorkingDirectoryTreeContent
        searchOpen={searchOpen}
        repoPath={repoPath}
        renderTree={() => (
          <VirtualList
            className="working-tree-list"
            items={rows}
            rowHeight={25}
            fillAvailableHeight
            getKey={(row) => row.entry.path}
            renderItem={renderRow}
            focusRequest={focusRequest}
          />
        )}
        onOpenFile={onOpenFile}
        onFilesChanged={handleSearchFilesChanged}
        activeFilePath={activeFilePath}
      />
      {context && (
        <WorkingDirectoryContextMenu
          context={context}
          placement={contextPlacement}
          menuRef={contextMenuRef}
          rootLabel={repoPath ? basename(repoPath) : uiText('Repository')}
          canPaste={Boolean(clipboard)}
          actions={toolActions}
          onClose={() => setContext(null)}
          onCreate={createEntry}
          onOpen={onOpenFile}
          onInfo={setFileInfoPath}
          onRename={rename}
          onCopy={(entry, cut) => setClipboard({ path: entry.path, kind: entry.kind, cut })}
          onPaste={() => {
            void pasteInto(targetFolder);
          }}
          onDelete={remove}
          onExternal={(path, action) => {
            if (repoPath) void openRepositoryPath({ path, action, repoPath });
          }}
        />
      )}
      {repoPath && fileInfoPath && <WorkingDirectoryFileInfoDialog repoPath={repoPath} path={fileInfoPath} onClose={() => setFileInfoPath(null)} />}
    </div>
  );
};
