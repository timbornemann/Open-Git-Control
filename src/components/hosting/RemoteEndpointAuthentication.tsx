import { useId, useState } from 'react';
import { KeyRound, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { useI18n } from '@/i18n';
import type { HostingConnection } from '@/types/hostingDtos';
import type { GitRemoteDto, RemotePreferences } from '@/types/remoteTransfers';
import './remote-endpoint-authentication.css';

type Props = {
  remote: GitRemoteDto;
  preferences: RemotePreferences;
  connections: HostingConnection[];
  disabled: boolean;
  bind: (name: string, url: string, connectionId: string, resolutionUrl?: string) => void;
  setCredentialMode: (name: string, url: string, mode: 'hosting' | 'system') => void;
  unbind?: (name: string, url: string) => void;
};

const accountName = (account: HostingConnection) => [account.label, account.username].filter(Boolean).join(' · ');

export function RemoteEndpointAuthentication(props: Props) {
  const { t } = useI18n();
  const { remote, connections, disabled } = props;
  const editorId = useId();
  const [editing, setEditing] = useState(false);
  const accounts = connections.filter((connection) => connection.authenticated || connection.hasCredentials);
  const signedIn = accounts.filter((connection) => connection.authenticated);
  const [connectionId, setConnectionId] = useState(() => {
    const boundId = props.preferences.bindings?.find((binding) => binding.remoteName === remote.name && binding.repository)?.repository?.connectionId;
    return accounts.find((account) => account.id === boundId)?.id ?? (accounts.length === 1 ? accounts[0].id : '');
  });
  return (
    <section className="remote-configuration__authentication">
      <div className="remote-access__heading">
        <h4>{t('ui.remoteEndpointAuthentication.accessForThisRemote')}</h4>
        <Button size="xs" aria-expanded={editing} aria-controls={editorId} disabled={disabled} onClick={() => setEditing(!editing)}>
          {editing ? t('ui.remoteEndpointAuthentication.done') : t('ui.remoteEndpointAuthentication.changeAccess')}
        </Button>
      </div>
      {signedIn.length > 0 && (
        <p className="remote-access__session">
          <UserRound size={14} aria-hidden="true" />
          <span>
            {t('ui.remoteEndpointAuthentication.signedInToTheApp')} {signedIn.map(accountName).join(', ')}
          </span>
        </p>
      )}
      <div id={editorId}>
        {editing && accounts.length > 0 && (
          <label className="remote-access__account-choice">
            {t('ui.remoteEndpointAuthentication.appAccountForOptionalAssignment')}
            <select
              aria-label={t('ui.remoteEndpointAuthentication.accountForName', { name: remote.name })}
              value={connectionId}
              disabled={disabled}
              onChange={(event) => setConnectionId(event.target.value)}
            >
              <option value="">{t('ui.remoteEndpointAuthentication.selectAccount')}</option>
              {accounts.map((connection) => (
                <option key={connection.id} value={connection.id}>
                  {accountName(connection)} · {connection.baseUrl}
                </option>
              ))}
            </select>
          </label>
        )}
        {editing && !accounts.length && <p>{t('ui.remoteEndpointAuthentication.signInToAppAccountsUnderAccounts')}</p>}
        {[...new Set([...remote.fetchUrls, ...remote.pushUrls])].map((url) => (
          <EndpointAccount key={url} {...props} url={url} connectionId={connectionId} editing={editing} hasAccounts={accounts.length > 0} />
        ))}
      </div>
      {editing && <small>{t('ui.remoteEndpointAuthentication.accessChangesAreAppliedWhenYouChoose')}</small>}
    </section>
  );
}

function EndpointAccount({
  remote,
  preferences,
  connections,
  disabled,
  bind,
  setCredentialMode,
  unbind,
  url,
  connectionId,
  editing,
  hasAccounts,
}: Props & { url: string; connectionId: string; editing: boolean; hasAccounts: boolean }) {
  const { t } = useI18n();
  const [resolutionUrl, setResolutionUrl] = useState(url);
  const binding = preferences.bindings?.find((candidate) => candidate.remoteName === remote.name && candidate.url === url);
  const account = connections.find((connection) => connection.id === binding?.repository?.connectionId);
  const usesAppAccount = Boolean(binding?.repository && binding.credentialMode !== 'system' && url.startsWith('https://'));
  const ssh = /^(ssh:\/\/|[^/\s]+@[^:]+:)/i.test(url);
  return (
    <div className="remote-configuration__endpoint-account">
      <small className="remote-configuration__endpoint-url">{url}</small>
      <div className="remote-access__current">
        {usesAppAccount ? <UserRound size={16} aria-hidden="true" /> : <KeyRound size={16} aria-hidden="true" />}
        <div>
          <strong>
            {usesAppAccount
              ? t('ui.remoteEndpointAuthentication.gitAccessThroughAppAccount')
              : ssh
                ? t('ui.remoteEndpointAuthentication.sshAccess')
                : t('ui.remoteEndpointAuthentication.existingGitAccess')}
          </strong>
          {usesAppAccount && (
            <small>
              {account ? accountName(account) : binding!.repository!.connectionId} · {binding!.repository!.fullPath}
            </small>
          )}
          <p>
            {usesAppAccount
              ? account?.authenticated || account?.hasCredentials
                ? t('ui.remoteEndpointAuthentication.fetchPullAndPushUseTheSaved')
                : t('ui.remoteEndpointAuthentication.thisAppAccountIsSignedOutOr')
              : t('ui.remoteEndpointAuthentication.gitUsesItsExistingCredentialsOrPublic')}
          </p>
          {!usesAppAccount && (
            <small>
              {ssh ? t('ui.remoteEndpointAuthentication.thisSshAddressUsesYourSshKey') : t('ui.remoteEndpointAuthentication.browserSignInIsForTheApp')}
            </small>
          )}
        </div>
      </div>
      {editing && (
        <div className="remote-access__editor">
          {binding?.repository && (
            <label>
              {t('ui.remoteEndpointAuthentication.authenticationForGitTransfers')}
              <select
                value={binding.credentialMode ?? 'hosting'}
                disabled={disabled}
                onChange={(event) => setCredentialMode(remote.name, url, event.target.value as 'hosting' | 'system')}
              >
                <option value="hosting">{t('ui.remoteEndpointAuthentication.assignedAppAccountHttps')}</option>
                <option value="system">{t('ui.remoteEndpointAuthentication.existingGitSshAccess')}</option>
              </select>
            </label>
          )}
          {hasAccounts && (
            <>
              {!/^https?:\/\//i.test(url) && (
                <label>
                  {t('ui.remoteEndpointAuthentication.repositoryWebAddress')}
                  <TextField value={resolutionUrl} disabled={disabled} onChange={(event) => setResolutionUrl(event.target.value)} />
                  <small>{t('ui.remoteEndpointAuthentication.forAnSshAliasEnterTheActual')}</small>
                </label>
              )}
              <div className="hosting-actions">
                <ActionRequirement
                  reason={
                    disabled
                      ? null
                      : !connectionId
                        ? t('ui.remoteEndpointAuthentication.chooseAnAppAccount')
                        : !resolutionUrl.trim()
                          ? t('ui.remoteEndpointAuthentication.enterTheRepositoryWebAddress')
                          : null
                  }
                >
                  <Button disabled={disabled} onClick={() => bind(remote.name, url, connectionId, resolutionUrl.trim())}>
                    {t('ui.remoteEndpointAuthentication.assignAppAccount')}
                  </Button>
                </ActionRequirement>
              </div>
            </>
          )}
          {binding && unbind && (
            <Button disabled={disabled} onClick={() => unbind(remote.name, url)}>
              {t('ui.remoteEndpointAuthentication.removeAccountAssignment')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
