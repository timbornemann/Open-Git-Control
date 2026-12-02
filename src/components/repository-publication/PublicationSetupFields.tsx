import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import { useUIStore } from '@/contexts/AppStateContext';
import { providerLabels, useHostingState } from '@/components/hosting/hostingState';
import type { HostingConnection } from '@/types/hostingDtos';
import type { PublicationContext, PublicationSelection } from '@/types/repositoryPublication';
import { APPLICATION_OPEN_STAGING_COMMIT_EVENT } from '@/utils/layoutPreferences';
import { RepositoryCreationTarget } from './RepositoryCreationTarget';
import { PublicationRefs } from './PublicationRefs';

type Props = {
  step: number;
  context: PublicationContext;
  selection: PublicationSelection;
  connection?: HostingConnection;
  connections: HostingConnection[];
  chooseAccount: (id: string) => void;
  created: boolean;
  busy: boolean;
  edit: (patch: Partial<PublicationSelection>) => void;
  update: (value: PublicationSelection) => void;
};
export function PublicationSetupFields({ step, context, selection, connection, connections, chooseAccount, created, busy, edit, update }: Props) {
  const { t } = useI18n();
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  return (
    <>
      {step === 1 && (
        <section className="publication-section">
          <p className="publication-help">{t('ui.publicationSetupFields.createAnEmptyHostedRepositoryForThis')}</p>
          <div className="publication-grid">
            <label>
              {t('ui.publicationSetupFields.providerServerAndAccount')}
              <select
                aria-label={t('ui.publicationSetupFields.providerServerAndAccount')}
                value={connection?.id || ''}
                disabled={busy || created}
                onChange={(event) => chooseAccount(event.target.value)}
              >
                <option value="">{t('ui.publicationSetupFields.chooseAccount')}</option>
                {connections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {providerLabels[c.provider]} · {c.baseUrl} · {c.username || c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('ui.publicationSetupFields.repositoryName')}
              <TextField
                value={selection.creation.name}
                disabled={busy || created}
                maxLength={100}
                onChange={(event) => edit({ creation: { ...selection.creation, name: event.target.value } })}
              />
            </label>
          </div>
          {!connection ? (
            <div className="publication-prerequisite">
              <p>{t('ui.publicationSetupFields.connectAHostingAccountToCreateA')}</p>
              <Button
                onClick={() => {
                  useHostingState.getState().navigate('connections');
                  setActiveTab('hosting');
                }}
              >
                {t('ui.publicationSetupFields.accountsServers')}
              </Button>
            </div>
          ) : (
            <RepositoryCreationTarget
              connection={connection}
              creation={selection.creation}
              disabled={busy || created}
              onChange={(creation) => edit({ creation })}
            />
          )}
          <div className="publication-grid">
            <label>
              {t('ui.publicationSetupFields.descriptionOptional')}
              <TextField
                value={selection.creation.description || ''}
                disabled={busy || created}
                onChange={(event) => edit({ creation: { ...selection.creation, description: event.target.value } })}
              />
            </label>
            <label>
              {t('ui.publicationSetupFields.visibility')}
              <select
                aria-label={t('ui.publicationSetupFields.visibility')}
                disabled={busy || created}
                value={selection.creation.private ? 'private' : 'public'}
                onChange={(event) => edit({ creation: { ...selection.creation, private: event.target.value === 'private' } })}
              >
                <option value="private">{t('ui.publicationSetupFields.private')}</option>
                <option value="public">{t('ui.publicationSetupFields.public')}</option>
              </select>
            </label>
          </div>
        </section>
      )}
      {step === 2 && (
        <section className="publication-section">
          <div className="publication-grid">
            <label>
              {t('ui.publicationSetupFields.newRemoteName')}
              <TextField disabled={busy || created} value={selection.remoteName} onChange={(event) => edit({ remoteName: event.target.value })} />
              <small>
                {context.snapshot.remotes.length
                  ? t('ui.publicationSetupFields.existingRemotesAreKeptAlongsideThisConnection')
                  : t('ui.publicationSetupFields.originIsTheUsualFirstConnection')}
              </small>
            </label>
            <label>
              {t('ui.publicationSetupFields.transportAuthentication')}
              <select
                aria-label={t('ui.publicationSetupFields.transportAuthentication')}
                disabled={busy || created}
                value={`${selection.transport}:${selection.credentialMode}`}
                onChange={(event) => {
                  const [transport, credentialMode] = event.target.value.split(':');
                  edit({
                    transport: transport as PublicationSelection['transport'],
                    credentialMode: credentialMode as PublicationSelection['credentialMode'],
                  });
                }}
              >
                <option value="https:connection">
                  {t('ui.publicationSetupFields.https')}
                  {t('ui.publicationSetupFields.selectedAppAccount')}
                </option>
                <option value="https:system">
                  {t('ui.publicationSetupFields.https')}
                  {t('ui.publicationSetupFields.systemCredentials')}
                </option>
                <option value="ssh:system">
                  {t('ui.publicationSetupFields.ssh')}
                  {t('ui.publicationSetupFields.systemKeys')}
                </option>
              </select>
            </label>
          </div>
          {context.snapshot.remotes.length > 0 && (
            <label className="publication-check">
              <input
                type="checkbox"
                checked={selection.makePrimary}
                disabled={busy || created}
                onChange={(event) => edit({ makePrimary: event.target.checked })}
              />
              {t('ui.publicationSetupFields.useAsNewPrimaryTarget')}
            </label>
          )}
          <p className="publication-help">
            {context.snapshot.remotes.length && !selection.makePrimary
              ? t('ui.publicationSetupFields.hostingFetchPullPushDefaultsAndTracking')
              : t('ui.publicationSetupFields.afterVerifiedUploadThisConnectionBecomesThe')}
          </p>
          <PublicationRefs context={context} selection={selection} disabled={busy} update={update} />
          {context.dirtyFiles > 0 && (
            <div className="publication-working-changes">
              <strong>
                {context.dirtyFiles} {t('ui.publicationSetupFields.uncommittedFileChanges')}
              </strong>
              <p>{t('ui.publicationSetupFields.onlyCommitsAreUploadedCommitTheseChanges')}</p>
              <Button disabled={busy} onClick={() => window.dispatchEvent(new Event(APPLICATION_OPEN_STAGING_COMMIT_EVENT))}>
                {t('ui.publicationSetupFields.openStaging')}
              </Button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
