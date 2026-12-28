import React from 'react';
import { ChevronRight, Download, FolderPlus } from 'lucide-react';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui/Button';
import { RepositoryIcon } from '@/components/repository-icon/RepositoryIcon';
import { useSidebarRepositoryMenu } from './useSidebarRepositoryMenu';

type Props = {
  activeRepo: string | null;
  count: number;
  isRestoringRepos: boolean;
  onOpenRepoTab: () => void;
  onOpenFolder: () => void;
  onCloneByUrl: () => void;
};

export const LocalReposSidebarContent: React.FC<Props> = ({ activeRepo, count, isRestoringRepos, onOpenRepoTab, onOpenFolder, onCloneByUrl }) => {
  const { t, locale } = useI18n();
  const contextMenu = useSidebarRepositoryMenu(
    (_, view = onOpenRepoTab) => view(),
    (path) => path === activeRepo,
  );
  const activeName = activeRepo?.split(/[\\/]/).filter(Boolean).pop() || activeRepo;

  return (
    <div className="local-repos-sidebar">
      <div className="local-repos-sidebar__count">
        <span>{t('ui.localReposSidebarContent.saved')}</span>
        <strong>{count.toLocaleString(locale)}</strong>
      </div>
      <section className="local-repos-sidebar__workspace" aria-label={t('ui.localReposSidebarContent.activeRepository')}>
        <h2 className="local-repos-sidebar__group-label">{t('ui.localReposSidebarContent.activeRepository')}</h2>
        {activeRepo ? (
          <Button
            variant="ghost"
            className="local-repos-sidebar__active"
            icon={<RepositoryIcon repoPath={activeRepo} name={activeName || activeRepo} size={26} />}
            onClick={onOpenRepoTab}
            title={activeRepo}
            aria-haspopup="menu"
            aria-expanded={contextMenu.path === activeRepo}
            onContextMenu={(event) => contextMenu.open(event, activeRepo)}
            onKeyDown={(event) => contextMenu.keyboard(event, activeRepo)}
          >
            <span className="local-repos-sidebar__active-label">
              <strong>{activeName}</strong>
              <em>{activeRepo}</em>
            </span>
            <ChevronRight size={14} aria-hidden="true" />
          </Button>
        ) : (
          <p className="local-repos-sidebar__empty" role="status">
            {isRestoringRepos ? t('ui.localReposSidebarContent.restoringRepositories') : t('ui.localReposSidebarContent.noActiveRepository')}
          </p>
        )}
      </section>
      <nav className="local-repos-sidebar__actions" aria-label={t('ui.localReposSidebarContent.repositoryActions')}>
        <h2 className="local-repos-sidebar__group-label">{t('ui.localReposSidebarContent.actions')}</h2>
        <Button variant="ghost" icon={<FolderPlus size={15} />} onClick={onOpenFolder}>
          {t('ui.localReposSidebarContent.addRepository')}
        </Button>
        <Button variant="ghost" icon={<Download size={15} />} onClick={onCloneByUrl}>
          {t('ui.localReposSidebarContent.cloneFromUrl')}
        </Button>
      </nav>
      {contextMenu.menu}
    </div>
  );
};
