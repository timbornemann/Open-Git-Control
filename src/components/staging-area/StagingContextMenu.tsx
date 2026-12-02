import { openSystemTools } from '@/app/state/systemToolsStore';
import { useLayoutEffect, useRef, useState } from 'react';
import { useI18n } from '@/i18n';
import type { FileSection, StagingContextMenuState } from './types';
import type { useFileOperations } from './useFileOperations';
import { dirname, extensionPattern, toGitPath } from './utils';
import { escapeGitignoreLiteralPath } from './gitignorePattern';

type StagingContextMenuProps = {
  contextMenu: StagingContextMenuState | null;
  fileOps: ReturnType<typeof useFileOperations>;
  onUntrackFiles?: (path: string) => void;
};

const CTX_MENU_WIDTH = 220;
const CTX_MENU_HEIGHT = 260;
const CTX_MENU_MARGIN = 8;

export const StagingContextMenu: React.FC<StagingContextMenuProps> = ({ contextMenu, fileOps, onUntrackFiles }) => {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!contextMenu) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, [contextMenu]);

  useLayoutEffect(() => {
    if (!contextMenu) return;
    // A file near the bottom or right edge of the window must not anchor the
    // menu at the raw click point: the number of items varies (ignore rules,
    // stash actions, ...), so an unclamped position can push part of the menu
    // past the viewport where it is visually cut off.
    const place = () => {
      const width = menuRef.current?.offsetWidth || CTX_MENU_WIDTH;
      const height = menuRef.current?.offsetHeight || CTX_MENU_HEIGHT;
      setPlacement({
        left: Math.max(CTX_MENU_MARGIN, Math.min(contextMenu.x, window.innerWidth - width - CTX_MENU_MARGIN)),
        top: Math.max(CTX_MENU_MARGIN, Math.min(contextMenu.y, window.innerHeight - height - CTX_MENU_MARGIN)),
      });
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (menuRef.current) observer?.observe(menuRef.current);
    window.addEventListener('resize', place);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [contextMenu, fileOps.lfs?.loading]);

  if (!contextMenu) return null;

  const contextEntry = contextMenu.entry;
  const contextSection: FileSection = contextMenu.section;
  const contextDir = dirname(contextEntry.path);
  const contextTopDir = contextDir.includes('/') ? contextDir.split('/')[0] : '';
  const contextExtPattern = extensionPattern(contextEntry.path);
  const lfs = fileOps.lfs;
  const lfsState = lfs?.stateFor(contextEntry.path, contextSection);
  const closeContextMenu = () => fileOps.setContextMenu(null);

  return (
    <div className="ctx-menu-backdrop" onClick={closeContextMenu}>
      <div
        ref={menuRef}
        className="ctx-menu staging-context-menu"
        role="menu"
        aria-label={contextEntry.path}
        style={{ left: placement.left, top: placement.top }}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            closeContextMenu();
          }
          if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            const items = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
            const current = items.indexOf(document.activeElement as HTMLButtonElement);
            const next =
              event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
            items[next]?.focus();
          }
        }}
      >
        <div className="ctx-menu-header">{contextEntry.path}</div>
        {lfs && (
          <>
            <button
              className="ctx-menu-item"
              disabled={fileOps.isMutating || !lfs.available || !lfsState?.eligible || (lfsState.configured && lfsState.pointer)}
              title={lfsState?.reason || lfs.error}
              onClick={() => {
                closeContextMenu();
                lfs.configure(contextEntry, contextSection, 'file');
              }}
            >
              <span className="ctx-menu-icon" aria-hidden="true">
                LFS
              </span>
              {lfs.loading
                ? t('ui.stagingContextMenu.checkingGitLfs')
                : lfsState?.needsRestage
                  ? t('ui.stagingContextMenu.gitLfsOptions')
                  : lfsState?.configured && lfsState.pointer
                    ? t('ui.stagingContextMenu.gitLfsAlreadyConfigured')
                    : t('ui.stagingContextMenu.manageWithGitLfs')}
            </button>
            {lfsState?.extension && (
              <button
                className="ctx-menu-item"
                disabled={fileOps.isMutating || !lfs.available || !lfsState.eligible}
                onClick={() => {
                  closeContextMenu();
                  fileOps.trackFileTypeWithLfs(contextEntry, contextSection);
                }}
              >
                <span className="ctx-menu-icon" aria-hidden="true">
                  LFS
                </span>
                {t('ui.stagingContextMenu.manageFileTypeWithGitLfsExtension', { extension: lfsState.extension })}
              </button>
            )}
            {lfs.error && <div className="ctx-menu-header">{lfs.error}</div>}
            {!lfs.loading && !lfs.available && (
              <button
                className="ctx-menu-item"
                onClick={() => {
                  closeContextMenu();
                  openSystemTools('git-lfs');
                }}
              >
                {t('ui.stagingContextMenu.installGitLfs')}
              </button>
            )}
            <div className="ctx-menu-sep" />
          </>
        )}
        <button
          className="ctx-menu-item"
          disabled={fileOps.isMutating}
          onClick={() => {
            closeContextMenu();
            void fileOps.openRepositoryPath(contextEntry.path, 'reveal');
          }}
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.fileManager')}
          </span>
          {t('ui.stagingContextMenu.showInFileManager')}
        </button>
        <button
          className="ctx-menu-item"
          disabled={fileOps.isMutating}
          onClick={() => {
            closeContextMenu();
            void fileOps.openRepositoryPath(contextEntry.path, 'open');
          }}
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.open')}
          </span>
          {t('ui.stagingContextMenu.openFile')}
        </button>
        <button
          className="ctx-menu-item"
          disabled={fileOps.isMutating}
          onClick={() => {
            closeContextMenu();
            void fileOps.openRepositoryPath(contextEntry.path, 'openWith');
          }}
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.openWith')}
          </span>
          {t('ui.stagingContextMenu.openWith')}
        </button>
        <div className="ctx-menu-sep" />
        <button
          className="ctx-menu-item"
          disabled={fileOps.isMutating}
          onClick={() => {
            closeContextMenu();
            fileOps.stashFile(contextEntry.path, contextSection);
          }}
          data-tutorial="stash-file"
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.stash')}
          </span>
          {t('generated.components.staging_area.stagingcontextmenu.stash_file_4af4bc1d')}
        </button>
        <button
          className="ctx-menu-item"
          disabled={fileOps.isMutating}
          onClick={() => {
            closeContextMenu();
            fileOps.stashAll();
          }}
          data-tutorial="stash-all"
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.all')}
          </span>
          {t('generated.components.staging_area.stagingcontextmenu.stash_all_changes_e6f3a2ed')}
        </button>
        <div className="ctx-menu-sep" />
        <button
          className="ctx-menu-item"
          onClick={() => {
            closeContextMenu();
            fileOps.addIgnoreRule(contextEntry, contextSection, escapeGitignoreLiteralPath(toGitPath(contextEntry.path)));
          }}
          data-tutorial="ignore-file"
        >
          <span className="ctx-menu-icon" aria-hidden="true">
            {t('ui.menuAbbreviations.ignore')}
          </span>
          {t('generated.components.staging_area.stagingcontextmenu.add_file_to_gitignore_45f071fe')}
        </button>
        {contextSection !== 'untracked' && onUntrackFiles && (
          <button
            className="ctx-menu-item"
            disabled={fileOps.isMutating}
            onClick={() => {
              closeContextMenu();
              onUntrackFiles(contextEntry.path);
            }}
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              −
            </span>
            {t('ui.stagingContextMenu.stopTrackingFiles')}
          </button>
        )}
        {contextDir && (
          <button
            className="ctx-menu-item"
            onClick={() => {
              closeContextMenu();
              fileOps.addIgnoreRule(contextEntry, contextSection, `${escapeGitignoreLiteralPath(contextDir)}/`);
            }}
            data-tutorial="ignore-folder"
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.folder')}
            </span>
            {t('ui.stagingContextMenu.ignoreFolderContextDir', { contextDir })}
          </button>
        )}
        {contextTopDir && contextTopDir !== contextDir && (
          <button
            className="ctx-menu-item"
            onClick={() => {
              closeContextMenu();
              fileOps.addIgnoreRule(contextEntry, contextSection, `${escapeGitignoreLiteralPath(contextTopDir)}/`);
            }}
            data-tutorial="ignore-parent"
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.topFolder')}
            </span>
            {t('ui.stagingContextMenu.ignoreTopLevelFolderContextTopDir', { contextTopDir })}
          </button>
        )}
        {contextExtPattern && (
          <button
            className="ctx-menu-item"
            onClick={() => {
              closeContextMenu();
              fileOps.addIgnoreRule(contextEntry, contextSection, contextExtPattern);
            }}
            data-tutorial="ignore-type"
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.fileType')}
            </span>
            {t('ui.stagingContextMenu.ignoreFileTypeContextExtPattern', { contextExtPattern })}
          </button>
        )}
      </div>
    </div>
  );
};
