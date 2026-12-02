import { useCallback, useEffect, useState } from 'react';
import { LogOut, Pencil, Plus, Server, ShieldCheck, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { hostingClient } from '@/services/hostingClient';
import { useI18n } from '@/i18n';
import type { HostingConnection } from '@/types/hostingDtos';
import { providerLabels, useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingConnectionEditor } from './HostingConnectionEditor';
import { useAppToast } from '@/hooks/useAppToast';

export function HostingConnections({ headingId }: { headingId?: string } = {}) {
  const { t } = useI18n();
  const { connections, setConnections, refresh } = useHostingState();
  const [editor, setEditor] = useState<{ connection: HostingConnection | null } | null>(null);
  const showToast = useAppToast();
  const reportError = useCallback(
    (message: string) => showToast(t('ui.common.labelValue', { label: t('ui.hostingConnections.hostingOperationFailed'), value: message }), true),
    [showToast, t],
  );
  const task = useHostingTask('connections', reportError);
  const { run } = task;
  const reload = useCallback(() => hostingClient.request('connections', undefined), []);
  const updated = (values: HostingConnection[]) => {
    setConnections(values);
    refresh();
  };
  useEffect(() => {
    void run(reload, setConnections);
  }, [run, reload, setConnections]);
  const editorRequest = useHostingState((state) => state.connectionEditorRequest);
  useEffect(() => {
    const connection = connections.find((candidate) => candidate.id === editorRequest);
    if (!connection) return;
    setEditor({ connection });
    useHostingState.getState().requestConnectionEditor(null);
  }, [connections, editorRequest]);
  return (
    <section className="hosting-connections">
      <div className="hosting-section-heading">
        <div>
          <h2 id={headingId} tabIndex={headingId ? -1 : undefined}>
            {t('ui.hostingConnections.connectedAccounts')}
          </h2>
          <p className="hosting-help">{t('ui.hostingConnections.eachAccountKeepsItsOwnRepositoriesAnd')}</p>
        </div>
        <Button variant="primary" icon={<Plus size={14} />} disabled={task.busy} onClick={() => setEditor({ connection: null })}>
          {t('ui.hostingConnections.addConnection')}
        </Button>
      </div>
      <div className="hosting-card-grid">
        {connections.map((connection) => (
          <article className="hosting-card hosting-account" key={connection.id}>
            <header className="hosting-account__header">
              <span className="hosting-signet" aria-hidden="true">
                <Server size={18} />
              </span>
              <div>
                <h3>{connection.label}</h3>
                <span>{providerLabels[connection.provider]}</span>
              </div>
              <StatusBadge tone={connection.authenticated ? 'success' : 'warning'}>
                {connection.authenticated ? t('ui.hostingConnections.connected') : t('ui.hostingConnections.signInRequired')}
              </StatusBadge>
            </header>
            <dl className="hosting-properties">
              <div>
                <dt>{t('ui.hostingConnections.server')}</dt>
                <dd>{connection.baseUrl}</dd>
              </div>
              <div>
                <dt>{t('ui.hostingConnections.account')}</dt>
                <dd>{connection.username ?? t('ui.hostingConnections.signedOut')}</dd>
              </div>
            </dl>
            {connection.hasCredentials && connection.tokenPersisted === false && (
              <p className="hosting-help">{t('ui.hostingConnections.credentialsStoredForThisSessionOnly')}</p>
            )}
            <div className="hosting-account__actions">
              {connection.hasCredentials && !connection.authenticated && (
                <Button
                  icon={<ShieldCheck size={13} />}
                  disabled={task.busy}
                  onClick={() =>
                    void task.run(async () => {
                      await hostingClient.request('capabilities', { connectionId: connection.id });
                      return reload();
                    }, updated)
                  }
                >
                  {t('ui.hostingConnections.verifyConnection')}
                </Button>
              )}
              <Button icon={<Pencil size={13} />} disabled={task.busy} onClick={() => setEditor({ connection })}>
                {t('ui.hostingConnections.edit')}
              </Button>
              {connection.hasCredentials && (
                <Button
                  variant="ghost"
                  icon={<LogOut size={13} />}
                  disabled={task.busy}
                  onClick={() =>
                    void task.run(async () => {
                      await hostingClient.request('logout', { connectionId: connection.id });
                      return reload();
                    }, updated)
                  }
                >
                  {t('ui.hostingConnections.signOut')}
                </Button>
              )}
              <Button
                variant="ghost"
                className="hosting-account__remove"
                icon={<Trash2 size={13} />}
                disabled={task.busy}
                onClick={() =>
                  void task.run(async () => {
                    await hostingClient.request('removeConnection', { connectionId: connection.id });
                    return reload();
                  }, updated)
                }
              >
                {t('ui.hostingConnections.remove')}
              </Button>
            </div>
          </article>
        ))}
      </div>
      {!connections.length && !task.busy && (
        <div className="hosting-empty">
          <Server size={30} aria-hidden="true" />
          <h3>{t('ui.hostingConnections.noConnectionsYet')}</h3>
          <p>{t('ui.hostingConnections.addAnAccountToSeeYourRepositories')}</p>
        </div>
      )}
      {task.busy && (
        <p className="hosting-notice" role="status">
          {t('ui.hostingConnections.loadingConnections')}
        </p>
      )}
      {editor && <HostingConnectionEditor connection={editor.connection} onClose={() => setEditor(null)} />}
    </section>
  );
}
