import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Download, FolderOpen, Loader2, RefreshCw, Tag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { hostingClient } from '@/services/hostingClient';
import { useAppStateReader, useGitStore } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingCapabilities, HostingPage, HostingRelease } from '@/types/hostingDtos';
import { hostedRepositoryKey, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingReleaseFiles } from './HostingReleaseFiles';
import { HostingReleaseList } from './HostingReleaseList';
import { normalizeRepoPathKey } from '@/utils/repoPath';
import './hosting-releases.css';

export function HostingReleases({
  repository,
  capabilities,
  repoPath,
  localPaths = [],
  onClone,
}: {
  repository: HostedRepository;
  capabilities: HostingCapabilities;
  repoPath: string | null;
  localPaths?: string[];
  onClone?: (repository: HostedRepository) => void;
}) {
  const { t, locale } = useI18n();
  const readAppState = useAppStateReader();
  const activeRepo = useGitStore((state) => state.activeRepo);
  const revision = useHostingState((state) => state.revision);
  const refresh = useHostingState((state) => state.refresh);
  const task = useHostingTask(hostedRepositoryKey(repository));
  const { run } = task;
  const [page, setPage] = useState<HostingPage<HostingRelease>>({ items: [], nextCursor: null });
  const [selectedPath, setSelectedPath] = useState('');
  const [pendingPath, setPendingPath] = useState('');
  const cloneField = useRef<HTMLSelectElement>(null);
  const paths = [...new Set([...(repoPath ? [repoPath] : []), ...localPaths])];
  const path = paths.find((candidate) => normalizeRepoPathKey(candidate) === normalizeRepoPathKey(selectedPath)) || (paths.length === 1 ? paths[0] : '');
  const reload = useCallback(() => hostingClient.request('releases', { repository: repository.ref }), [repository]);
  useEffect(() => {
    setPage({ items: [], nextCursor: null });
    void run(reload, setPage);
  }, [reload, revision, run]);
  useEffect(() => {
    if (!pendingPath || normalizeRepoPathKey(activeRepo || '') !== normalizeRepoPathKey(pendingPath)) return;
    setPendingPath('');
    readAppState().ui.onOpenReleaseCreator(repository.ref);
  }, [pendingPath, activeRepo, repository.ref, readAppState]);
  const openCreator = () =>
    void task.run(
      async () => {
        if (!path) return '';
        const active = readAppState().repository.activeRepo;
        if (normalizeRepoPathKey(active || '') !== normalizeRepoPathKey(path)) {
          const opened = await readAppState().repository.onSwitchRepo(path);
          if (!opened) return '';
        }
        return path;
      },
      (openedPath) => setPendingPath(openedPath),
    );
  return (
    <div className="hosting-releases">
      <header className="hosting-releases-toolbar">
        <div className="hosting-releases-toolbar__title">
          <Tag size={17} aria-hidden="true" />
          <h2>{capabilities.releases === 'native' ? t('ui.hostingReleases.releaseHistory') : t('ui.hostingReleases.tagHistory')}</h2>
          {page.items.length > 0 && <span title={t('ui.hostingReleases.loadedVersions')}>{page.items.length.toLocaleString(locale)}</span>}
        </div>
        <div className="hosting-releases-toolbar__actions">
          {paths.length > 1 && (
            <select
              ref={cloneField}
              className="ui-field"
              aria-label={t('ui.hostingReleases.localClone')}
              value={path}
              onChange={(event) => setSelectedPath(event.target.value)}
              disabled={task.busy}
            >
              <option value="" disabled>
                {t('ui.hostingReleases.chooseClone')}
              </option>
              {paths.map((localPath) => (
                <option key={localPath} value={localPath}>
                  {localPath}
                </option>
              ))}
            </select>
          )}
          <Button icon={<RefreshCw size={14} />} disabled={task.busy} onClick={refresh}>
            {t('ui.common.refresh')}
          </Button>
          {paths.length ? (
            <ActionRequirement
              reason={!task.busy && !path ? t('ui.hostingReleases.chooseTheLocalCloneForReleaseCreation') : null}
              remedy={{ label: t('ui.hostingReleases.chooseClone'), onClick: () => cloneField.current?.focus() }}
            >
              <Button variant="primary" icon={<Plus size={14} />} disabled={task.busy || !path} onClick={openCreator}>
                {capabilities.releases === 'native' ? t('ui.hostingReleases.createRelease') : t('ui.hostingReleases.createTagNotes')}
              </Button>
            </ActionRequirement>
          ) : (
            <>
              {onClone && (
                <Button icon={<Download size={14} />} onClick={() => onClone(repository)}>
                  {t('ui.hostingReleases.cloneToCreateARelease')}
                </Button>
              )}
              <Button icon={<FolderOpen size={14} />} onClick={() => void readAppState().repository.onOpenFolder()}>
                {t('ui.hostingReleases.openLocalRepository')}
              </Button>
            </>
          )}
        </div>
      </header>
      {capabilities.releases !== 'native' && (
        <p className="hosting-help">
          {capabilities.releases === 'downloads'
            ? t('ui.hostingReleases.thisProviderUsesTagsAndSeparateDownloads')
            : t('ui.hostingReleases.thisProviderPublishesTagsReleaseNotesCan')}
        </p>
      )}
      {capabilities.releases === 'downloads' && <HostingReleaseFiles repository={repository.ref} />}
      {page.items.length > 0 && (
        <HostingReleaseList repository={repository.ref} releases={page.items} showAssets={capabilities.releaseAssets && capabilities.releases === 'native'} />
      )}
      {!page.items.length && !task.busy && !task.error && (
        <div className="hosting-empty hosting-releases-empty">
          <Tag size={28} aria-hidden="true" />
          <h3>{capabilities.releases === 'native' ? t('ui.hostingReleases.noReleasesYet') : t('ui.hostingReleases.noTagsYet')}</h3>
          <p>{t('ui.hostingReleases.prepareNewVersionsInTheReleaseCreator')}</p>
        </div>
      )}
      {page.nextCursor && (
        <div className="hosting-releases-pagination">
          <Button
            disabled={task.busy}
            onClick={() =>
              void task.run(
                () => hostingClient.request('releases', { repository: repository.ref, cursor: page.nextCursor! }),
                (next) => setPage((previous) => ({ ...next, items: [...previous.items, ...next.items] })),
              )
            }
          >
            {t('ui.hostingReleases.loadMore')}
          </Button>
        </div>
      )}
      {task.busy && (
        <p className="hosting-releases-loading" role="status">
          <Loader2 size={15} className="spin" aria-hidden="true" />
          {capabilities.releases === 'native' ? t('ui.hostingReleases.loadingReleases') : t('ui.hostingReleases.loadingTags')}
        </p>
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
    </div>
  );
}
