import { Check, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { useUIStore } from '@/contexts/AppStateContext';
import { providerLabels } from '@/components/hosting/hostingState';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import type { HostingConnection } from '@/types/hostingDtos';
import type { PublicationSelection, RepositoryPublication } from '@/types/repositoryPublication';
import { APPLICATION_OPEN_STAGING_COMMIT_EVENT } from '@/utils/layoutPreferences';
type Props = {
  record: RepositoryPublication;
  selection: PublicationSelection;
  connection?: HostingConnection;
  busy: boolean;
  publish: (options?: { confirmCandidate?: boolean; retryCreation?: boolean }) => Promise<void>;
};
export function PublicationSummary({ record, selection, connection, busy, publish }: Props) {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const onOpenRemoteConfig = useUIStore((s) => s.onOpenRemoteConfig);
  const created = Boolean(record.repository);
  return (
    <section className="publication-section">
      <dl className="publication-summary">
        <div>
          <dt>{t('ui.publicationSummary.hostingTarget')}</dt>
          <dd>
            {connection && providerLabels[connection.provider]} · {connection?.baseUrl}
            <br />
            {connection?.username} · {record.repository?.fullName || `${selection.creation.namespace}/${selection.creation.name}`}
          </dd>
        </div>
        <div>
          <dt>{t('ui.publicationSummary.connection')}</dt>
          <dd>
            {selection.remoteName} · {selection.transport.toUpperCase()} ·{' '}
            {selection.creation.private ? t('ui.publicationSummary.private') : t('ui.publicationSummary.public')}
          </dd>
        </div>
        <div>
          <dt>{t('ui.publicationSummary.contentToUpload')}</dt>
          <dd>
            {t('ui.publicationSummary.contentCounts', {
              commitCount: record.commitCount ?? t('utils.display.noValue'),
              branchCount: record.branches.length,
              tagCount: record.tags.length,
            })}
          </dd>
        </div>
      </dl>
      <ul className="publication-captured-refs">
        {record.branches.map((b) => (
          <li key={b.destinationBranch}>
            <span>
              {b.sourceBranch} → {b.destinationBranch}
            </span>
            <code>{b.sourceOid.slice(0, 12)}</code>
          </li>
        ))}
        {record.tags.map((tag) => (
          <li key={`tag-${tag.name}`}>
            <span>{t('ui.publicationSummary.tagName', { name: tag.name })}</span>
            <code>{tag.oid.slice(0, 12)}</code>
          </li>
        ))}
      </ul>
      {created && (
        <div className="publication-status">
          <Check size={15} />
          <span>
            {t('ui.publicationSummary.repositoryCreationStatus', {
              name: record.repository!.fullName,
              status:
                record.stage === 'setup-pending'
                  ? t('ui.publicationSummary.uploadVerifiedSetupPending')
                  : record.stage === 'uploaded'
                    ? t('ui.publicationSummary.uploadVerified')
                    : record.stage === 'connected'
                      ? t('ui.publicationSummary.connected')
                      : t('ui.publicationSummary.connectionPending'),
            })}
          </span>
        </div>
      )}
      {record.stage === 'uncertain' && (
        <div className="publication-prerequisite">
          <p>{t('ui.publicationSummary.creationWasInterruptedTheServerStateIs')}</p>
          {record.candidate && (
            <>
              <p>
                {record.candidate.fullName} · {record.candidate.htmlUrl}
              </p>
              <Button disabled={busy} onClick={() => void publish({ confirmCandidate: true })}>
                {t('ui.publicationSummary.explicitlyUseThisVerifiedRepository')}
              </Button>
            </>
          )}
          {!record.candidate && record.message && (
            <Button disabled={busy} onClick={() => void publish({ retryCreation: true })}>
              {t('ui.publicationSummary.checkServerAgainAndRetryCreation')}
            </Button>
          )}
        </div>
      )}
      {!record.branches.length && created && (
        <Button disabled={busy} onClick={() => window.dispatchEvent(new Event(APPLICATION_OPEN_STAGING_COMMIT_EVENT))}>
          {t('ui.publicationSummary.makeFirstCommitInStaging')}
        </Button>
      )}
      {created && (
        <Button variant="ghost" icon={<ExternalLink size={14} />} onClick={() => void openExternalUrl(record.repository!.htmlUrl)}>
          {t('ui.publicationSummary.openHostedRepository')}
        </Button>
      )}
      <Button variant="ghost" disabled={busy} onClick={() => onOpenRemoteConfig()}>
        {t('ui.publicationSummary.remoteConfiguration')}
      </Button>
    </section>
  );
}
