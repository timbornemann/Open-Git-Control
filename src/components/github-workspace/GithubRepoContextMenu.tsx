import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Copy, Download, FolderGit2, FolderOpen, Info, Star } from 'lucide-react';
import { useAppToast } from '@/hooks/useAppToast';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import type { GitHubRepositoryDto } from '@/types/githubDtos';
import { copyTextToClipboard } from '@/utils/clipboard';

export type GithubRepoContextMenuState = { x: number; y: number; repo: GitHubRepositoryDto };

type Props = {
  menu: GithubRepoContextMenuState;
  localPaths: string[];
  online: boolean;
  pinned: boolean;
  onClose: () => void;
  onOpenDetails: (repo: GitHubRepositoryDto) => void;
  onOpenLocalTab: (path: string) => void;
  onClone: (repo: GitHubRepositoryDto) => void;
  onTogglePin: (repo: GitHubRepositoryDto) => void;
};

const MENU_MARGIN = 8;

export const GithubRepoContextMenu: React.FC<Props> = ({ menu, localPaths, online, pinned, onClose, onOpenDetails, onOpenLocalTab, onClone, onTogglePin }) => {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const showToast = useAppToast();
  const menuRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<{ left: number; top: number } | null>(null);
  const { repo } = menu;

  useLayoutEffect(() => {
    const element = menuRef.current;
    if (!element) return;
    const width = element.offsetWidth;
    const height = element.offsetHeight;
    setPlacement({
      left: Math.max(MENU_MARGIN, Math.min(menu.x, window.innerWidth - width - MENU_MARGIN)),
      top: Math.max(MENU_MARGIN, Math.min(menu.y, window.innerHeight - height - MENU_MARGIN)),
    });
    element.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [menu, localPaths.length, online]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onClose);
    };
  }, [onClose]);

  const runAction = (action: () => void) => {
    onClose();
    action();
  };

  const openFolder = async (path: string) => {
    try {
      const result = await gitClient.openRepositoryPath({ action: 'open', repoPath: path });
      if (!result.success) throw new Error(result.error || t('ui.githubRepoContextMenu.couldNotOpenTheFolder'));
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('ui.githubRepoContextMenu.couldNotOpenTheFolder'), true);
    }
  };

  const copyUrl = async () => {
    const copied = await copyTextToClipboard(repo.htmlUrl);
    showToast(copied ? t('ui.githubRepoContextMenu.gitHubUrlCopied') : t('ui.githubRepoContextMenu.couldNotCopyTheGitHubUrl'), !copied);
  };

  return createPortal(
    <div
      className="repo-list-context-backdrop"
      onMouseDown={onClose}
      onContextMenu={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div
        ref={menuRef}
        className="repo-list-context-menu github-repo-context-menu"
        role="menu"
        aria-label={t('ui.githubRepoContextMenu.actionsForFullName', { fullName: repo.fullName })}
        style={{ left: placement?.left ?? menu.x, top: placement?.top ?? menu.y, visibility: placement ? 'visible' : 'hidden' }}
        onMouseDown={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
      >
        <div className="repo-list-context-header" title={repo.fullName}>
          {repo.fullName}
        </div>
        <button type="button" role="menuitem" className="repo-list-context-action" onClick={() => runAction(() => onOpenDetails(repo))}>
          <Info size={14} /> {t('ui.githubRepoContextMenu.openRepositoryDetails')}
        </button>
        {localPaths.map((path) => {
          const suffix = localPaths.length > 1 ? ` · ${path.split(/[\\/]/).filter(Boolean).slice(-2).join('/')}` : '';
          return (
            <React.Fragment key={path}>
              <button type="button" role="menuitem" className="repo-list-context-action" title={path} onClick={() => runAction(() => onOpenLocalTab(path))}>
                <FolderGit2 size={14} />{' '}
                <span>
                  {t('ui.githubRepoContextMenu.openRepositoryTab')}
                  {suffix}
                </span>
              </button>
              <button type="button" role="menuitem" className="repo-list-context-action" title={path} onClick={() => runAction(() => void openFolder(path))}>
                <FolderOpen size={14} />{' '}
                <span>
                  {t('ui.githubRepoContextMenu.openInFileManager')}
                  {suffix}
                </span>
              </button>
            </React.Fragment>
          );
        })}
        <div className="repo-list-context-separator" role="separator" />
        <button type="button" role="menuitem" className="repo-list-context-action" onClick={() => runAction(() => void openExternalUrl(repo.htmlUrl))}>
          <ArrowUpRight size={14} /> {t('ui.githubRepoContextMenu.openOnGitHub')}
        </button>
        <button type="button" role="menuitem" className="repo-list-context-action" onClick={() => runAction(() => void copyUrl())}>
          <Copy size={14} /> {t('ui.githubRepoContextMenu.copyGitHubUrl')}
        </button>
        <div className="repo-list-context-separator" role="separator" />
        <button type="button" role="menuitem" className="repo-list-context-action" disabled={!online} onClick={() => runAction(() => onTogglePin(repo))}>
          <Star size={14} fill={pinned ? 'currentColor' : 'none'} />
          {pinned ? t('ui.githubRepoContextMenu.removePin') : t('ui.githubRepoContextMenu.pinRepository')}
        </button>
        {online && !localPaths.length && (
          <button type="button" role="menuitem" className="repo-list-context-action" onClick={() => runAction(() => onClone(repo))}>
            <Download size={14} /> {t('ui.githubRepoContextMenu.cloneRepository')}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
};
