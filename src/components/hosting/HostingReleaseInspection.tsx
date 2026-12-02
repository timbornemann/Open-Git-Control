import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import type { HostingReleaseTarget } from '@/types/hostingDtos';

export function HostingReleaseInspection({
  inspection,
  busy,
  native,
  onPublish,
  onSuggest,
  onTransfer,
}: {
  inspection: HostingReleaseTarget;
  busy: boolean;
  native: boolean;
  onPublish: () => void;
  onSuggest: () => void;
  onTransfer: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="hosting-card">
      <h3>{t('ui.hostingReleaseInspection.reviewedPublicationRevision')}</h3>
      <p>
        {t('ui.hostingReleaseInspection.local')}
        <code>{inspection.localSha ?? '—'}</code>
      </p>
      <p>
        {t('ui.hostingReleaseInspection.remote')}
        <code>{inspection.remoteSha ?? '—'}</code>
      </p>
      <p>
        {t('ui.hostingReleaseInspection.ahead')}
        {inspection.ahead}
        {t('ui.hostingReleaseInspection.behind')}
        {inspection.behind}
      </p>
      {inspection.pushBlockedReason && <p>{inspection.pushBlockedReason}</p>}
      <div className="hosting-actions">
        <Button variant="primary" disabled={busy || !inspection.canReleaseRemote} onClick={onPublish}>
          {native ? t('ui.hostingReleaseInspection.publishRemoteRevision') : t('ui.hostingReleaseInspection.createTagOnRemoteRevision')}
        </Button>
        <Button type="button" disabled={busy} onClick={onSuggest}>
          {t('ui.hostingReleaseInspection.suggestNextVersionTag')}
        </Button>
        {inspection.localSha && (!inspection.remoteSha || inspection.ahead > 0) && (
          <Button disabled={busy} onClick={onTransfer}>
            {t('ui.hostingReleaseInspection.pushLocalRevisionFirst')}
          </Button>
        )}
      </div>
    </div>
  );
}
