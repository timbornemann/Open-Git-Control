import type { Ref } from 'react';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import type { HostingProvider } from '@/types/hostingDtos';

export function HostingBrowserLoginFields({
  provider,
  editing,
  clientId,
  setClientId,
  clientIdRef,
  clientSecret,
  setClientSecret,
  redirectUri,
  setRedirectUri,
  callbackRef,
  allowHttpLoopback,
  setAllowHttpLoopback,
  loopbackRef,
}: {
  provider: HostingProvider;
  editing: boolean;
  clientId: string;
  setClientId: (value: string) => void;
  clientIdRef: Ref<HTMLInputElement>;
  clientSecret: string;
  setClientSecret: (value: string) => void;
  redirectUri: string;
  setRedirectUri: (value: string) => void;
  callbackRef: Ref<HTMLInputElement>;
  allowHttpLoopback: boolean;
  setAllowHttpLoopback: (value: boolean) => void;
  loopbackRef: Ref<HTMLInputElement>;
}) {
  const { t } = useI18n();
  return (
    <>
      <p className="hosting-help">
        {provider === 'github' ? t('ui.hostingBrowserLoginFields.githubDeviceLogin') : t('ui.hostingBrowserLoginFields.useTheCredentialsOfAnOauthApplication')}
      </p>
      <label>
        {t('ui.hostingBrowserLoginFields.oauthClientIdConsumerKey')}
        <TextField ref={clientIdRef} value={clientId} onChange={(event) => setClientId(event.target.value)} autoComplete="off" />
      </label>
      {provider !== 'github' && (
        <>
          <label>
            {provider === 'forgejo' || provider === 'gitlab'
              ? t('ui.hostingBrowserLoginFields.clientSecretForConfidentialApplications')
              : t('ui.hostingBrowserLoginFields.clientSecret')}
            <TextField
              type="password"
              autoComplete="off"
              value={clientSecret}
              onChange={(event) => setClientSecret(event.target.value)}
              placeholder={editing ? t('ui.hostingBrowserLoginFields.leaveBlankToKeep') : ''}
            />
          </label>
          {provider === 'forgejo' && <p className="hosting-help">{t('ui.hostingBrowserLoginFields.ifConfidentialClientIsEnabledInForgejo')}</p>}
          <label>
            {t('ui.hostingBrowserLoginFields.registeredCallbackUrl')}
            <TextField ref={callbackRef} value={redirectUri} onChange={(event) => setRedirectUri(event.target.value)} />
          </label>
          <p className="hosting-help">{t('ui.hostingBrowserLoginFields.registerThisExactAddressInTheOauth')}</p>
        </>
      )}
      {provider === 'bitbucket-data-center' && (
        <label className="hosting-checkbox">
          <input ref={loopbackRef} type="checkbox" checked={allowHttpLoopback} onChange={(event) => setAllowHttpLoopback(event.target.checked)} />
          {t('ui.hostingBrowserLoginFields.administratorPermitsThisHttpLoopbackCallback')}
        </label>
      )}
    </>
  );
}
