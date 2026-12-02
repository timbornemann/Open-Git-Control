import { Button } from '@/components/ui/Button';
import { ChevronRight, ExternalLink, Paperclip, Tag } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useId, useState } from 'react';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { useI18n } from '@/i18n';
import type { HostedRepositoryRef, HostingRelease } from '@/types/hostingDtos';
import { formatDate, formatDateTime } from '@/utils/dateTime';
import { HostingReleaseFiles } from './HostingReleaseFiles';
import { HostingReleaseNotes } from './HostingReleaseNotes';
import './hosting-releases.css';

function ReleaseAttachments({ repository, releaseId }: { repository: HostedRepositoryRef; releaseId: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <details className="hosting-release-attachments" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <ChevronRight size={13} className="hosting-release-attachments__chevron" aria-hidden="true" />
        <Paperclip size={13} aria-hidden="true" />
        {t('ui.hostingReleaseList.attachments')}
      </summary>
      {open && <HostingReleaseFiles repository={repository} releaseId={releaseId} embedded />}
    </details>
  );
}

function ReleaseEntry({ repository, release, showAssets }: { repository: HostedRepositoryRef; release: HostingRelease; showAssets: boolean }) {
  const { t, locale } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const titleId = useId();
  const hasDate = Boolean(release.publishedAt && Number.isFinite(new Date(release.publishedAt).getTime()) && !release.draft);
  return (
    <article className="hosting-release" role="listitem" aria-labelledby={titleId}>
      <div className="hosting-release__meta">
        <span className="hosting-release__version">
          <Tag size={15} aria-hidden="true" />
          {release.tagName}
        </span>
        {hasDate && (
          <time dateTime={release.publishedAt} title={formatDateTime(release.publishedAt!, locale, { dateStyle: 'long', timeStyle: 'short' })}>
            {formatDate(release.publishedAt!, locale, { dateStyle: 'medium' })}
          </time>
        )}
        <div className="hosting-release__states">
          {release.draft && <StatusBadge tone="warning">{t('ui.hostingReleaseList.draft')}</StatusBadge>}
          {release.prerelease && <StatusBadge tone="info">{t('ui.hostingReleaseList.prerelease')}</StatusBadge>}
        </div>
      </div>
      <div className="hosting-release__content">
        <header className="hosting-release__header">
          <h3 id={titleId}>{release.name || release.tagName}</h3>
          <Button size="xs" icon={<ExternalLink size={13} />} onClick={() => void openExternalUrl(release.htmlUrl)}>
            {t('ui.hostingReleaseList.openInBrowser')}
          </Button>
        </header>
        <HostingReleaseNotes body={release.body} />
        {showAssets && <ReleaseAttachments repository={repository} releaseId={release.id} />}
      </div>
    </article>
  );
}

export function HostingReleaseList({ repository, releases, showAssets }: { repository: HostedRepositoryRef; releases: HostingRelease[]; showAssets: boolean }) {
  const { t } = useI18n();
  return (
    <div className="hosting-release-history" role="list" aria-label={t('ui.hostingReleaseList.releaseHistory')}>
      {releases.map((release) => (
        <ReleaseEntry
          key={`${repository.connectionId}:${repository.repositoryId}:${repository.fullPath}:${release.id}`}
          repository={repository}
          release={release}
          showAssets={showAssets}
        />
      ))}
    </div>
  );
}
