import { RichMessage } from '@/components/ui/RichMessage';
import { openSystemTools } from '@/app/state/systemToolsStore';
import { isSystemToolAvailable } from '@/services/systemToolsAvailability';
import { Button } from '@/components/ui/Button';
import { ActionRequirementHelp } from '@/components/ui/ActionRequirement';
import { HostingCliSignIn } from './HostingCliSignIn';
import { HostingBrowserLoginFields } from './HostingBrowserLoginFields';
import { browserSignInRequirement, type BrowserRequirement } from './hostingConnectionRequirements';
import { TextField } from '@/components/ui/TextField';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { HostingDialog } from './HostingDialog';
import { hostingClient } from '@/services/hostingClient';
import { appClient } from '@/services/appClient';
import { ipcActionError } from '@/utils/ipcActionError';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import type { HostingConnection, HostingProvider } from '@/types/hostingDtos';
import { providerLabels, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { useAppToast } from '@/hooks/useAppToast';

const defaultServerUrls: Record<HostingProvider, string> = {
  github: 'https://github.com',
  forgejo: '',
  gitlab: 'https://gitlab.com',
  'bitbucket-cloud': 'https://bitbucket.org',
  'bitbucket-data-center': '',
};

function tokenHelp(provider: HostingProvider, t: CatalogTranslateFn) {
  return provider === 'github' ? t('ui.hostingConnectionEditor.githubToken') : t('ui.hostingConnectionEditor.enterAPersonalAccessTokenFromThis');
}

function signInDialogState({
  browserMode,
  busy,
  token,
  browserRequirement,
  requirementId,
  t,
}: {
  browserMode: boolean;
  busy: boolean;
  token: string;
  browserRequirement: BrowserRequirement | null;
  requirementId: string;
  t: CatalogTranslateFn;
}) {
  const requirement = browserMode && !busy ? browserRequirement : null;
  return {
    reason: requirement?.reason,
    confirmLabel: t(browserMode ? 'ui.hostingAuthenticationActions.signInInBrowser' : 'ui.hostingAuthenticationActions.signInWithToken'),
    confirmDisabled: busy || (browserMode ? Boolean(browserRequirement) : !token.trim()),
    confirmDescriptionId: requirement ? requirementId : undefined,
  };
}

export function HostingConnectionEditor({ connection, onClose }: { connection: HostingConnection | null; onClose: () => void }) {
  const { t } = useI18n();
  const formId = useId();
  const requirementId = `${formId}-requirement`;
  const { setConnections, refresh } = useHostingState();
  const [editing, setEditing] = useState<string | undefined>(connection?.id);
  const [provider, setProvider] = useState<HostingProvider>(connection?.provider ?? 'github');
  const [label, setLabel] = useState(connection?.label ?? '');
  const [baseUrl, setBaseUrl] = useState(connection?.baseUrl ?? '');
  const [apiBaseUrl, setApiBaseUrl] = useState(connection?.apiBaseUrl ?? '');
  const [token, setToken] = useState('');
  const [username, setUsername] = useState(connection?.username ?? '');
  const [email, setEmail] = useState('');
  const [clientId, setClientId] = useState(connection?.oauth?.clientId ?? '');
  const [clientSecret, setClientSecret] = useState('');
  const [redirectUri, setRedirectUri] = useState(connection?.oauth?.redirectUri ?? 'http://127.0.0.1:42873/oauth/callback');
  const [allowHttpLoopback, setAllowHttpLoopback] = useState(connection?.oauth?.allowHttpLoopback ?? false);
  const [signInMethod, setSignInMethod] = useState<'token' | 'browser'>(connection?.oauth ? 'browser' : 'token');
  const savedOAuth = useRef(connection?.oauth);
  const clientIdField = useRef<HTMLInputElement>(null);
  const serverField = useRef<HTMLInputElement>(null);
  const callbackField = useRef<HTMLInputElement>(null);
  const loopbackField = useRef<HTMLInputElement>(null);
  const browserRequirement = browserSignInRequirement(
    { provider, clientId, serverUrl: baseUrl || defaultServerUrls[provider], redirectUri, allowHttpLoopback },
    t,
  );
  const configureBrowser = () => {
    if (!browserRequirement) return;
    const field = { clientId: clientIdField, server: serverField, callback: callbackField, loopback: loopbackField }[browserRequirement.field];
    field.current?.focus();
    field.current?.scrollIntoView?.({ block: 'nearest' });
  };
  const [device, setDevice] = useState<{ connectionId: string; code: string; userCode: string; url: string; interval: number; expires: number } | null>(null);
  const [cliPreview, setCliPreview] = useState<{ connectionId: string; username: string; host: string } | null>(null);
  const showToast = useAppToast();
  const reportError = useCallback(
    (message: string) => showToast(t('ui.common.labelValue', { label: t('ui.hostingConnectionEditor.hostingSignInFailed'), value: message }), true),
    [showToast, t],
  );
  const task = useHostingTask('connections', reportError);
  const browserMode = signInMethod === 'browser';
  const { reason, ...confirmAction } = signInDialogState({ browserMode, busy: task.busy, token, browserRequirement, requirementId, t });
  const auth = useRef({ generation: 0, connectionId: undefined as string | undefined });
  const { setError } = task;
  const cancelAuth = useCallback(() => {
    const connectionId = auth.current.connectionId;
    auth.current.generation++;
    auth.current.connectionId = undefined;
    if (connectionId) void hostingClient.request('cancelAuth', { connectionId }).catch(() => {});
  }, []);
  useEffect(() => cancelAuth, [cancelAuth]);
  const close = () => {
    cancelAuth();
    task.cancel();
    onClose();
  };
  const finish = useCallback(() => {
    auth.current.connectionId = undefined;
    onClose();
  }, [onClose]);
  const reload = useCallback(
    async (generation = auth.current.generation) => {
      const updated = await hostingClient.request('connections', undefined);
      if (generation === auth.current.generation) {
        setConnections(updated);
        refresh();
      }
    },
    [setConnections, refresh],
  );
  useEffect(() => {
    if (!device) return;
    let active = true;
    let polling = false;
    const timer = setInterval(
      () => {
        if (polling) return;
        if (Date.now() >= device.expires) {
          setDevice(null);
          return;
        }
        polling = true;
        void hostingClient
          .request('pollDeviceLogin', { connectionId: device.connectionId, deviceCode: device.code })
          .then(async (result) => {
            if (!active) return;
            if (result.status === 'success') {
              const generation = auth.current.generation;
              setDevice(null);
              await reload(generation);
              if (generation === auth.current.generation) finish();
            } else if (result.status === 'error') {
              setError(result.errorDescription || result.error);
              setDevice(null);
            }
          })
          .catch((error: Error) => {
            if (active) {
              setError(error.message);
              setDevice(null);
            }
          })
          .finally(() => {
            polling = false;
          });
      },
      Math.max(device.interval, 5) * 1000,
    );
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [device, reload, setError, finish]);
  const save = async (withOAuth: boolean) => {
    const oauth = withOAuth ? (clientId ? { clientId, redirectUri, allowHttpLoopback } : undefined) : savedOAuth.current;
    const saved = await hostingClient.request('saveConnection', {
      id: editing,
      provider,
      label: label || providerLabels[provider],
      baseUrl:
        baseUrl ||
        (provider === 'github'
          ? 'https://github.com'
          : provider === 'gitlab'
            ? 'https://gitlab.com'
            : provider === 'bitbucket-cloud'
              ? 'https://bitbucket.org'
              : ''),
      ...(apiBaseUrl ? { apiBaseUrl } : {}),
      ...(oauth ? { oauth } : {}),
      ...(withOAuth && clientSecret ? { clientSecret } : {}),
    });
    savedOAuth.current = saved.oauth;
    return saved;
  };
  const authenticate = (method: 'token' | 'browser' | 'device' | 'cli' | 'save') =>
    void task.run(async () => {
      if (method === 'cli' && !isSystemToolAvailable('github-cli')) {
        openSystemTools('github-cli');
        return;
      }
      const generation = ++auth.current.generation;
      setCliPreview(null);
      setDevice(null);
      const connection = await save(method === 'browser' || method === 'device' || (method === 'save' && browserMode));
      if (generation !== auth.current.generation) return;
      auth.current.connectionId = connection.id;
      setEditing(connection.id);
      setToken('');
      setClientSecret('');
      if (method === 'token')
        await hostingClient.request('login', { connectionId: connection.id, token, username: username || undefined, email: email || undefined });
      if (method === 'browser') await hostingClient.request('loginBrowser', { connectionId: connection.id });
      if (method === 'cli') {
        const preview = await hostingClient.request('inspectCliLogin', { connectionId: connection.id });
        if (generation === auth.current.generation) setCliPreview({ connectionId: connection.id, ...preview });
      }
      if (method === 'device') {
        const flow = await hostingClient.request('startDeviceLogin', { connectionId: connection.id });
        if (generation !== auth.current.generation) return;
        setDevice({
          connectionId: connection.id,
          code: flow.deviceCode,
          userCode: flow.userCode,
          url: flow.verificationUri,
          interval: flow.interval,
          expires: Date.now() + flow.expiresIn * 1000,
        });
        const browserError = await ipcActionError(
          () => appClient.openExternalUrl(flow.verificationUri),
          t('ui.hostingConnectionEditor.couldNotOpenTheSignInPage'),
        );
        if (browserError && generation === auth.current.generation) showToast(browserError, true);
      }
      if (generation === auth.current.generation) {
        await reload(generation);
        if (generation === auth.current.generation && method !== 'cli' && method !== 'device') finish();
      }
    });
  return (
    <HostingDialog
      open
      title={editing ? t('ui.hostingConnectionEditor.editConnection') : t('ui.hostingConnectionEditor.addConnection')}
      onClose={close}
      confirmForm={formId}
      {...confirmAction}
      onSecondaryAction={() => authenticate('save')}
      secondaryActionLabel={t('ui.hostingAuthenticationActions.saveWithoutSigningIn')}
      secondaryActionDisabled={task.busy}
    >
      <form
        id={formId}
        className="hosting-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (task.busy) return;
          if (signInMethod === 'browser' && browserRequirement) return configureBrowser();
          if (signInMethod === 'token' && !token.trim()) return;
          authenticate(signInMethod === 'browser' ? (provider === 'github' ? 'device' : 'browser') : 'token');
        }}
      >
        <p className="hosting-help">{t('ui.hostingConnectionEditor.chooseAProviderAndServerSignIn')}</p>
        <div className="hosting-form-grid">
          <label>
            {t('ui.hostingConnectionEditor.provider')}
            <select
              value={provider}
              disabled={Boolean(editing)}
              onChange={(event) => {
                setProvider(event.target.value as HostingProvider);
                setBaseUrl('');
                setApiBaseUrl('');
                setClientId('');
                setClientSecret('');
                setToken('');
                setUsername('');
                setEmail('');
                setAllowHttpLoopback(false);
              }}
            >
              {Object.entries(providerLabels).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('ui.common.name')}
            <TextField value={label} onChange={(event) => setLabel(event.target.value)} placeholder={providerLabels[provider]} />
          </label>
        </div>
        <label>
          {t('ui.hostingConnectionEditor.serverUrl')}
          <TextField
            ref={serverField}
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder={defaultServerUrls[provider] || 'https://git.example.com'}
          />
        </label>
        <details>
          <summary tabIndex={0}>{t('ui.hostingConnectionEditor.advancedServerSettings')}</summary>
          <div className="hosting-form hosting-form--nested">
            <label>
              {t('ui.hostingConnectionEditor.apiUrl')}
              <TextField
                value={apiBaseUrl}
                onChange={(event) => setApiBaseUrl(event.target.value)}
                placeholder={t('ui.hostingConnectionEditor.providerDefault')}
              />
            </label>
          </div>
        </details>
        <SegmentedControl
          ariaLabel={t('ui.hostingConnectionEditor.signInMethod')}
          value={signInMethod}
          disabled={task.busy}
          options={[
            { value: 'token', label: t('ui.hostingConnectionEditor.token') },
            { value: 'browser', label: t('ui.hostingConnectionEditor.browserOauth') },
          ]}
          onChange={(next) => {
            if (next === signInMethod) return;
            cancelAuth();
            task.cancel();
            setDevice(null);
            setCliPreview(null);
            setSignInMethod(next);
          }}
        />
        <section
          className="hosting-form hosting-auth-fields"
          aria-label={signInMethod === 'token' ? t('ui.hostingConnectionEditor.tokenSignIn') : t('ui.hostingConnectionEditor.browserSignIn')}
        >
          {signInMethod === 'token' ? (
            <>
              <p className="hosting-help">{tokenHelp(provider, t)}</p>
              <label>
                {t('ui.hostingConnectionEditor.token')}
                <TextField type="password" value={token} autoComplete="off" onChange={(event) => setToken(event.target.value)} />
              </label>
              <label>
                {t('ui.hostingConnectionEditor.usernameOptionalForGitCli')}
                <TextField value={username} onChange={(event) => setUsername(event.target.value)} />
              </label>
              {provider === 'bitbucket-cloud' && (
                <label>
                  {t('ui.hostingConnectionEditor.atlassianEmailOptional')}
                  <TextField type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
                </label>
              )}
            </>
          ) : (
            <HostingBrowserLoginFields
              provider={provider}
              editing={Boolean(editing)}
              clientId={clientId}
              setClientId={setClientId}
              clientIdRef={clientIdField}
              clientSecret={clientSecret}
              setClientSecret={setClientSecret}
              redirectUri={redirectUri}
              setRedirectUri={setRedirectUri}
              callbackRef={callbackField}
              allowHttpLoopback={allowHttpLoopback}
              setAllowHttpLoopback={setAllowHttpLoopback}
              loopbackRef={loopbackField}
            />
          )}
        </section>
        <ActionRequirementHelp
          id={requirementId}
          reason={reason}
          remedy={{ label: t('ui.hostingAuthenticationActions.configureOauth'), onClick: configureBrowser }}
        />
        {browserMode && provider === 'github' && <HostingCliSignIn busy={task.busy} signIn={() => authenticate('cli')} />}
      </form>
      {device && (
        <div className="hosting-form">
          <p>
            {t('ui.hostingConnectionEditor.enterThisCodeInTheBrowser')} <strong>{device.userCode}</strong>
          </p>
          <label>
            {t('ui.hostingConnectionEditor.signInPageAddress')}
            <input type="url" readOnly value={device.url} onFocus={(event) => event.currentTarget.select()} />
          </label>
        </div>
      )}
      {cliPreview && (
        <div className="hosting-card">
          <p>
            <RichMessage
              messageKey="ui.hostingConnectionEditor.cliAccountPreview"
              values={{ username: <strong>{cliPreview.username}</strong>, host: cliPreview.host }}
            />
          </p>
          <p className="hosting-help">{t('ui.hostingConnectionEditor.cliWorkflowScope')}</p>
          <Button
            disabled={task.busy}
            onClick={() =>
              void task.run(async () => {
                const preview = cliPreview;
                const generation = auth.current.generation;
                await hostingClient.request('loginWithCli', { connectionId: preview.connectionId, expectedUsername: preview.username });
                if (generation !== auth.current.generation) return;
                setCliPreview(null);
                await reload();
                if (generation === auth.current.generation) finish();
              })
            }
          >
            {t('ui.hostingConnectionEditor.connectThisAccount')}
          </Button>
        </div>
      )}
      {task.busy && <p role="status">{t('ui.hostingConnectionEditor.preparingConnection')}</p>}
    </HostingDialog>
  );
}
