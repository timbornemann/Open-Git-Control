import { Button } from '@/components/ui/Button';
import { Download, ExternalLink, File, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { hostingClient } from '@/services/hostingClient';
import type { HostedRepositoryRef, HostingPage, HostingReleaseAsset } from '@/types/hostingDtos';
import { useI18n } from '@/i18n';
import { useHostingTask } from './useHostingTask';
import { useHostingState } from './hostingState';
import './hosting-releases.css';

export function HostingReleaseFiles({ repository, releaseId, embedded = false }: { repository: HostedRepositoryRef; releaseId?: string; embedded?: boolean }) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const revision = useHostingState((state) => state.revision);
  const task = useHostingTask(`${repository.connectionId}:${repository.repositoryId}:${repository.fullPath}:files:${releaseId ?? 'downloads'}`);
  const [page, setPage] = useState<HostingPage<HostingReleaseAsset>>({ items: [], nextCursor: null });
  const { run } = task;
  const reload = useCallback(() => hostingClient.request('releaseAssets', { repository, releaseId }), [repository, releaseId]);
  const label = releaseId ? t('ui.hostingReleaseFiles.attachments') : t('ui.hostingReleaseFiles.repositoryDownloads');
  useEffect(() => {
    setPage({ items: [], nextCursor: null });
    void run(reload, setPage);
  }, [reload, revision, run]);
  return (
    <section className={`hosting-release-files${embedded ? ' hosting-release-files--embedded' : ''}`} aria-label={label}>
      {!embedded && (
        <h3>
          <Download size={15} aria-hidden="true" />
          {label}
        </h3>
      )}
      {page.items.map((asset) => (
        <div className="hosting-release-file" key={asset.id}>
          <span className="hosting-release-file__identity">
            <File size={14} aria-hidden="true" />
            <span title={asset.name}>{asset.name}</span>
          </span>
          <Button size="xs" aria-label={asset.name} icon={<ExternalLink size={13} />} variant="ghost" onClick={() => void openExternalUrl(asset.htmlUrl)}>
            {t('ui.common.open')}
          </Button>
        </div>
      ))}
      {!page.items.length && !task.busy && !task.error && <p className="hosting-release-files__empty">{t('ui.hostingReleaseFiles.noFilesAvailable')}</p>}
      {page.nextCursor && (
        <Button
          disabled={task.busy}
          onClick={() =>
            void run(
              () => hostingClient.request('releaseAssets', { repository, releaseId, cursor: page.nextCursor! }),
              (next) => setPage((current) => ({ ...next, items: [...current.items, ...next.items] })),
            )
          }
        >
          {t('ui.hostingReleaseFiles.loadMoreFiles')}
        </Button>
      )}
      {task.busy && (
        <p className="hosting-releases-loading" role="status">
          <Loader2 size={14} className="spin" aria-hidden="true" />
          {t('ui.hostingReleaseFiles.loadingFiles')}
        </p>
      )}
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
    </section>
  );
}
