import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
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
  const { t, locale } = useI18n();
  return (
    <div className="hosting-card">
      <h3>{t('ui.hostingReleaseInspection.reviewedPublicationRevision')}</h3>
      <p>
        <RichMessage messageKey="ui.hostingReleaseInspection.local" values={{ revision: <code>{inspection.localSha ?? t('utils.display.noValue')}</code> }} />
      </p>
      <p>
        <RichMessage messageKey="ui.hostingReleaseInspection.remote" values={{ revision: <code>{inspection.remoteSha ?? t('utils.display.noValue')}</code> }} />
      </p>
      <p>{t('ui.hostingReleaseInspection.divergence', { ahead: inspection.ahead.toLocaleString(locale), behind: inspection.behind.toLocaleString(locale) })}</p>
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
