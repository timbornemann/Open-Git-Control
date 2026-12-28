import { useRef, useState } from 'react';
import { useGitStore } from '@/contexts/AppStateContext';
import { useRepositoryActivity } from '@/hooks/useRepositoryActivity';
import { useRepositoryActivityVisibility } from '@/hooks/useRepositoryActivityVisibility';
import { useAppToast } from '@/hooks/useAppToast';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { useI18n } from '@/i18n';
import { RepositoryIcon } from '@/components/repository-icon/RepositoryIcon';
import { useSidebarRepositoryMenu } from './useSidebarRepositoryMenu';

export function RepositoryActivityRail() {
  const repositories = useGitStore((state) => state.openRepos);
  const activeRepo = useGitStore((state) => state.activeRepo);
  const restoring = useGitStore((state) => state.isRestoringRepos);
  const metadata = useGitStore((state) => state.repoMeta);
  const switchRepo = useGitStore((state) => state.onSwitchRepo);
  const openWorkspace = useGitStore((state) => state.onOpenRepoWorkspace);
  const entries = useRepositoryActivity(repositories, activeRepo, restoring, metadata);
  const visibilityRef = useRepositoryActivityVisibility<HTMLDivElement>(entries.map((entry) => entry.path));
  const { t, locale } = useI18n();
  const toast = useAppToast();
  const switching = useRef(false);
  const [busy, setBusy] = useState(false);

  const openRepository = async (path: string, view: () => void = openWorkspace) => {
    if (switching.current) return;
    switching.current = true;
    setBusy(true);
    try {
      if (await switchRepo(path)) view();
    } catch (error) {
      toast(error instanceof Error ? error.message : t('ui.repositoryActivityRail.couldNotOpenTheRepository'), true);
    } finally {
      switching.current = false;
      setBusy(false);
    }
  };

  const contextMenu = useSidebarRepositoryMenu(openRepository, (path) => !busy && entries.some((entry) => entry.path === path));
  if (!entries.length) return null;
  return (
    <div className="repository-activity-group" role="group" aria-label={t('ui.repositoryActivityRail.pinnedOrChangedRepositories')}>
      <div className="repository-activity-rail" ref={visibilityRef}>
        {entries.map((entry) => {
          const active = normalizeRepoPathKey(entry.path) === normalizeRepoPathKey(activeRepo || '');
          const count = entry.changeCount?.toLocaleString(locale);
          const countLabel =
            entry.changeCount === null
              ? t('ui.repositoryActivityRail.unknownChanges')
              : t('ui.repositoryActivityRail.changedFiles', { count: entry.changeCount, value: count });
          const status = entry.pinned ? `${t('ui.localRepositoriesView.pinned')} · ${countLabel}` : countLabel;
          const title = [entry.name, entry.path, status];
          if (entry.failed && entry.checkedAt !== null) {
            title.push(t('ui.repositoryActivityRail.refreshFailedLastChecked', { date: new Date(entry.checkedAt).toLocaleString(locale) }));
          }
          return (
            <button
              type="button"
              key={normalizeRepoPathKey(entry.path)}
              data-repository-activity-path={entry.path}
              className={`icon-btn repository-activity-button${active ? ' active' : ''}`}
              title={title.join('\n')}
              aria-label={`${entry.name}: ${status}${active ? t('ui.repositoryActivityRail.activeRepository') : ''}`}
              aria-current={active ? 'true' : undefined}
              aria-disabled={busy}
              onClick={() => void openRepository(entry.path)}
              aria-haspopup="menu"
              aria-expanded={contextMenu.path === entry.path}
              onContextMenu={(event) => contextMenu.open(event, entry.path)}
              onKeyDown={(event) => contextMenu.keyboard(event, entry.path)}
              onFocus={(event) => event.currentTarget.scrollIntoView?.({ block: 'nearest' })}
            >
              <RepositoryIcon repoPath={entry.path} name={entry.name} />
              {entry.pinned && <span className="repository-activity-pin" aria-hidden="true" />}
              {entry.changeCount !== null && entry.changeCount > 0 && (
                <span className="repository-activity-count" aria-hidden="true">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {contextMenu.menu}
    </div>
  );
}
