import { useState } from 'react';
import { GitBranch, Network, Plus, RotateCcw, Save } from 'lucide-react';
import { useI18n } from '@/i18n';
import { RemoteEndpointEditor } from './RemoteEndpointEditor';
import { RemoteConfigurationSelection } from './RemoteConfigurationSelection';
import { RemoteConfigurationHosting } from './RemoteConfigurationHosting';
import { RemotePullStrategy } from './RemotePullStrategy';
import { useRemoteConfiguration } from './useRemoteConfiguration';
import './hosting.css';
import './remote-configuration.css';
import { useOptionalUIContext } from '@/contexts/AppStateContext';
import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { remoteConfigurationIssue } from './remoteConfigurationValidation';

export function RemoteConfigurationView({ repoPath }: { repoPath: string | null }) {
  const { t, locale } = useI18n();
  const editor = useRemoteConfiguration(repoPath);
  const onPublish = useOptionalUIContext()?.onOpenRepositoryPublication;
  const [addRequest, setAddRequest] = useState<{ repoPath: string; id: number } | null>(null);
  const snapshot = editor.snapshot;
  const issue = snapshot ? remoteConfigurationIssue(snapshot, editor.preferences, t) : null;
  const addRemote = () => {
    if (!repoPath || !snapshot || editor.task.busy) return;
    setAddRequest((previous) => ({ repoPath, id: (previous?.id ?? 0) + 1 }));
  };
  if (!repoPath) return <p className="hosting-empty">{t('ui.remoteConfigurationView.openALocalRepositoryFirst')}</p>;
  return (
    <main className="remote-configuration hosting-workspace" aria-label={t('ui.remoteConfigurationView.remoteConfiguration')}>
      <header className="remote-configuration__heading">
        <div>
          <h1>{repoPath.split(/[\\/]/).pop()}</h1>
          <p title={repoPath}>{repoPath}</p>
        </div>
        {snapshot && (
          <div className="remote-configuration__context">
            <span>
              <GitBranch size={14} aria-hidden="true" />
              {snapshot.branch || t('ui.remoteConfigurationView.noBranchSelected')}
            </span>
            <span>
              <Network size={14} aria-hidden="true" />
              {t('ui.counts.remotes', { count: snapshot.remotes.length, value: snapshot.remotes.length.toLocaleString(locale) })}
            </span>
            <Button icon={<Plus size={14} />} disabled={editor.task.busy} onClick={addRemote}>
              {t('ui.remoteConfigurationView.addRemote')}
            </Button>
          </div>
        )}
      </header>
      <nav className="remote-configuration__navigation" aria-label={t('ui.remoteConfigurationView.jumpToSection')}>
        <a href="#remote-connections">{t('ui.remoteConfigurationView.remotes2')}</a>
        <a href="#remote-transfers">{t('ui.remoteConfigurationView.synchronization')}</a>
        {Boolean(snapshot?.remotes.length) && <a href="#remote-branches">{t('ui.remoteConfigurationView.branchesProfiles')}</a>}
        <a href="#remote-hosting">{t('ui.remoteConfigurationView.hostingTarget')}</a>
      </nav>
      <div className="remote-configuration__content" aria-busy={editor.task.busy}>
        {snapshot && (
          <>
            <section id="remote-connections" className="remote-configuration__section">
              <div className="remote-configuration__section-heading">
                <div>
                  <h2>{t('ui.remoteConfigurationView.remotes2')}</h2>
                  <p>{t('ui.remoteConfigurationView.aRemoteConnectsThisProjectToA')}</p>
                </div>
                {onPublish && (
                  <Button disabled={editor.task.busy} onClick={() => onPublish()}>
                    {t('ui.remoteConfigurationView.publishRepository')}
                  </Button>
                )}
              </div>
              <RemoteEndpointEditor
                key={repoPath}
                repoPath={repoPath}
                addRequest={addRequest?.repoPath === repoPath ? addRequest.id : 0}
                snapshot={snapshot}
                preferences={editor.preferences}
                connections={editor.connections}
                bind={editor.bind}
                setCredentialMode={editor.setCredentialMode}
                edit={editor.edit}
                request={editor.request}
                task={editor.task}
                reload={editor.reload}
                unbind={(name, url) => {
                  const next = {
                    ...editor.preferences,
                    bindings: editor.preferences.bindings?.filter((binding) => binding.remoteName !== name || binding.url !== url),
                  };
                  if (next.hostingRemote === name) {
                    delete next.hostingRemote;
                    delete next.hostingRepository;
                  }
                  editor.update(next);
                }}
              />
            </section>
            <div id="remote-transfers">
              {snapshot.remotes.length > 0 ? (
                <RemoteConfigurationSelection
                  snapshot={snapshot}
                  preferences={editor.preferences}
                  pullConfiguration={editor.pullConfiguration}
                  update={editor.update}
                  disabled={editor.task.busy}
                  setUpstream={editor.setUpstream}
                />
              ) : (
                <section className="remote-configuration__section">
                  <h2>{t('ui.remoteConfigurationView.synchronization')}</h2>
                  <p>{t('ui.remoteConfigurationView.addYourFirstRemoteAboveThenChoose')}</p>
                  <RemotePullStrategy
                    preferences={editor.preferences}
                    configuration={editor.pullConfiguration}
                    update={editor.update}
                    disabled={editor.task.busy}
                  />
                </section>
              )}
            </div>
            <RemoteConfigurationHosting preferences={editor.preferences} connections={editor.connections} update={editor.update} disabled={editor.task.busy} />
          </>
        )}
        {!snapshot && editor.task.busy && (
          <p className="remote-configuration__loading" role="status">
            {t('ui.remoteConfigurationView.loadingConnectionsAndSettings')}
          </p>
        )}
      </div>
      <footer className="remote-configuration__footer">
        <div className="remote-configuration__save-status" role="status">
          <strong>
            {editor.dirty ? t('ui.remoteConfigurationView.unsavedDraft') : editor.message || t('ui.remoteConfigurationView.localRepositorySettings')}
          </strong>
          <small>{t('ui.remoteConfigurationView.savesSynchronizationAndRepositoryBindingsRemoteAddresses')}</small>
        </div>
        <div className="hosting-actions">
          <Button icon={<RotateCcw size={14} />} disabled={editor.task.busy || !editor.dirty} onClick={editor.reset}>
            {t('ui.remoteConfigurationView.discardDraft')}
          </Button>
          <ActionRequirement
            reason={editor.task.busy ? null : issue}
            remedy={
              issue
                ? {
                    label: t('ui.remoteConfigurationView.reviewSelection'),
                    onClick: () => document.getElementById('remote-transfers')?.scrollIntoView({ block: 'start' }),
                  }
                : undefined
            }
          >
            <Button variant="primary" icon={<Save size={14} />} disabled={editor.task.busy || !snapshot} onClick={editor.save}>
              {t('ui.common.save')}
            </Button>
          </ActionRequirement>
        </div>
        {editor.task.error && (
          <div className="remote-configuration__error" role="alert">
            <strong>{t('ui.remoteConfigurationView.theChangeCouldNotBeApplied')}</strong>
            <details>
              <summary>{t('ui.remoteConfigurationView.technicalDetails')}</summary>
              <p>{editor.task.error}</p>
            </details>
          </div>
        )}
      </footer>
    </main>
  );
}
