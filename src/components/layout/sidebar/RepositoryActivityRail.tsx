import { useRef, useState } from 'react';
import { useGitStore, useUIStore } from '@/contexts/AppStateContext';
import { useRepositoryActivity } from '@/hooks/useRepositoryActivity';
import { useRepositoryActivityVisibility } from '@/hooks/useRepositoryActivityVisibility';
import { useAppToast } from '@/hooks/useAppToast';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import { useI18n } from '@/i18n';
import { RepositoryIcon } from '@/components/repository-icon/RepositoryIcon';
import { useRepositoryIconMenu } from '@/components/repository-icon/RepositoryIconMenu';

export function RepositoryActivityRail() {
  const repositories = useGitStore((state) => state.openRepos);
  const activeRepo = useGitStore((state) => state.activeRepo);
  const restoring = useGitStore((state) => state.isRestoringRepos);
  const metadata = useGitStore((state) => state.repoMeta);
  const switchRepo = useGitStore((state) => state.onSwitchRepo);
  const setActiveTab = useUIStore((state) => state.setActiveTab);
  const closeRunConfig = useUIStore((state) => state.onCloseRunConfig);
  const entries = useRepositoryActivity(repositories, activeRepo, restoring, metadata);
  const visibilityRef = useRepositoryActivityVisibility<HTMLDivElement>(entries.map((entry) => entry.path));
  const { t, locale } = useI18n();
  const toast = useAppToast();
  const switching = useRef(false);
  const [busy, setBusy] = useState(false);
  const logoMenu = useRepositoryIconMenu();

  const openRepository = async (path: string) => {
    if (switching.current) return;
    switching.current = true;
    setBusy(true);
    try {
      if (await switchRepo(path)) {
        setActiveTab('repo');
        closeRunConfig();
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : t('ui.repositoryActivityRail.couldNotOpenTheRepository'), true);
    } finally {
      switching.current = false;
      setBusy(false);
    }
  };

  if (!entries.length) return null;
  return (
    <div className="repository-activity-group" role="group" aria-label={t('ui.repositoryActivityRail.repositoriesWithChanges')}>
      <div className="repository-activity-rail" ref={visibilityRef}>
        {entries.map((entry) => {
          const active = normalizeRepoPathKey(entry.path) === normalizeRepoPathKey(activeRepo || '');
          const countLabel = t('ui.repositoryActivityRail.changedFiles', { count: entry.changeCount, value: entry.changeCount.toLocaleString(locale) });
          const title = `${entry.name}\n${entry.path}\n${countLabel}${entry.failed ? `\n${t('ui.repositoryActivityRail.refreshFailedLastChecked', { date: new Date(entry.checkedAt).toLocaleString(locale) })}` : ''}`;
          return (
            <button
              type="button"
              key={normalizeRepoPathKey(entry.path)}
              data-repository-activity-path={entry.path}
              className={`icon-btn repository-activity-button${active ? ' active' : ''}`}
              title={title}
              aria-label={`${entry.name}: ${countLabel}${active ? t('ui.repositoryActivityRail.activeRepository') : ''}`}
              aria-current={active ? 'true' : undefined}
              aria-disabled={busy}
              onClick={() => void openRepository(entry.path)}
              onContextMenu={(event) => logoMenu.open(event, entry.path)}
              onKeyDown={(event) => logoMenu.keyboard(event, entry.path)}
              onFocus={(event) => event.currentTarget.scrollIntoView?.({ block: 'nearest' })}
            >
              <RepositoryIcon repoPath={entry.path} name={entry.name} />
              <span className="repository-activity-count" aria-hidden="true">
                {entry.changeCount.toLocaleString(locale)}
              </span>
            </button>
          );
        })}
      </div>
      {logoMenu.menu}
    </div>
  );
}
