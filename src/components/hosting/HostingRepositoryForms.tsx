import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { TextField } from '@/components/ui/TextField';
import { useGitStore, useUIStore } from '@/contexts/AppStateContext';
import { hostingClient } from '@/services/hostingClient';
import { useI18n } from '@/i18n';
import { useHostingState } from './hostingState';
import { useHostingTask } from './useHostingTask';
import { HostingDialog } from './HostingDialog';
import { RepositoryCreationTarget } from '@/components/repository-publication/RepositoryCreationTarget';

export type HostingRepositoryFormMode = 'url' | 'create' | null;
export function HostingRepositoryForms({ mode, onClose }: { mode: HostingRepositoryFormMode; onClose: () => void }) {
  const { t } = useI18n();
  const state = useHostingState();
  const activeRepo = useGitStore((s) => s.activeRepo);
  const onPublish = useUIStore((s) => s.onOpenRepositoryPublication);
  const [connectionId, setConnectionId] = useState(state.connectionFilter);
  const [repositoryUrl, setRepositoryUrl] = useState('');
  const [name, setName] = useState('');
  const [namespace, setNamespace] = useState('');
  const [projectKey, setProjectKey] = useState<string | undefined>();
  const [description, setDescription] = useState('');
  const [isPrivate, setPrivate] = useState(true);
  const [initializeReadme, setInitializeReadme] = useState(true);
  const task = useHostingTask(`${connectionId}/${mode}/${activeRepo ?? ''}`);
  const connection = state.connections.find((c) => c.id === connectionId && c.authenticated);
  const accountField = useRef<HTMLSelectElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  const urlField = useRef<HTMLInputElement>(null);
  const targetFields = useRef<HTMLDivElement>(null);
  const hasAccounts = state.connections.some((account) => account.authenticated);
  const missingField = !connection
    ? 'account'
    : mode === 'url'
      ? !repositoryUrl.trim()
        ? 'url'
        : null
      : !name.trim()
        ? 'name'
        : !namespace
          ? 'namespace'
          : connection.provider === 'bitbucket-cloud' && !projectKey
            ? 'project'
            : null;
  const requirement =
    missingField === 'account'
      ? hasAccounts
        ? t('ui.hostingRepositoryForms.chooseASignedInAccountFirst')
        : t('ui.hostingRepositoryForms.connectAHostingAccountFirst')
      : missingField === 'url'
        ? t('ui.hostingRepositoryForms.enterTheRepositoryUrl')
        : missingField === 'name'
          ? t('ui.hostingRepositoryForms.enterARepositoryName')
          : missingField === 'namespace'
            ? t('ui.hostingRepositoryForms.chooseTheAccountOrganizationNamespaceOrWorkspace')
            : missingField === 'project'
              ? t('ui.hostingRepositoryForms.selectABitbucketProjectExplicitly')
              : null;
  const remedy = {
    label: missingField === 'account' && !hasAccounts ? t('ui.hostingRepositoryForms.connectAccount') : t('ui.hostingRepositoryForms.completeField'),
    onClick: () => {
      if (missingField === 'account' && !hasAccounts) {
        onClose();
        state.navigate('connections');
      } else if (missingField === 'account') accountField.current?.focus();
      else if (missingField === 'name') nameField.current?.focus();
      else if (missingField === 'url') urlField.current?.focus();
      else targetFields.current?.querySelector<HTMLElement>(`[data-creation-field="${missingField}"]`)?.focus();
    },
  };
  const create = () =>
    void task.run(
      async () => {
        if (!connection) throw new Error(t('ui.hostingRepositoryForms.selectAnAccountFirst'));
        await hostingClient.request('verifyCreationTarget', {
          connectionId: connection.id,
          namespace: namespace || undefined,
          projectKey,
          name,
          private: isPrivate,
        });
        const repo = await hostingClient.request('createRepository', {
          connectionId: connection.id,
          namespace: namespace || undefined,
          projectKey,
          name,
          description,
          private: isPrivate,
          initializeReadme: connection.provider === 'bitbucket-data-center' ? false : initializeReadme,
        });
        return repo;
      },
      (repo) => {
        state.refresh();
        state.select(repo);
        onClose();
      },
    );
  const open = () =>
    void task.run(
      async () => {
        if (!connection) throw new Error(t('ui.hostingRepositoryForms.selectAnAccountFirst'));
        const repo = await hostingClient.request('resolveRepository', { connectionId: connection.id, url: repositoryUrl });
        if (!repo) throw new Error(t('ui.hostingRepositoryForms.theRepositoryUrlDoesNotBelongTo'));
        return repo;
      },
      (repo) => {
        state.select(repo);
        onClose();
      },
    );
  return (
    <HostingDialog
      open={mode !== null}
      title={mode === 'url' ? t('ui.hostingRepositoryForms.openRepositoryByUrl') : t('ui.hostingRepositoryForms.newRepository')}
      onClose={() => {
        if (!task.busy) onClose();
      }}
    >
      <form
        className="hosting-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!task.busy) {
            if (mode === 'url') open();
            else create();
          }
        }}
      >
        <label>
          {t('ui.hostingRepositoryForms.serverAndAccount')}
          <select ref={accountField} required value={connectionId} onChange={(event) => setConnectionId(event.target.value)} disabled={task.busy}>
            <option value="">{t('ui.hostingRepositoryForms.selectAccount')}</option>
            {state.connections
              .filter((c) => c.authenticated)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} · {c.username ?? c.baseUrl}
                </option>
              ))}
          </select>
        </label>
        {mode === 'url' ? (
          <>
            <p className="hosting-help">{t('ui.hostingRepositoryForms.openRepositoriesOutsideYourCatalogTooClone')}</p>
            <label>
              {t('ui.hostingRepositoryForms.repositoryUrl')}
              <TextField
                ref={urlField}
                required
                value={repositoryUrl}
                onChange={(event) => setRepositoryUrl(event.target.value)}
                placeholder={t('ui.inputExamples.hostedProjectUrl')}
              />
            </label>
            <ActionRequirement reason={!task.busy ? requirement : null} remedy={remedy}>
              <Button type="submit" variant="primary" disabled={task.busy || Boolean(missingField)}>
                {t('ui.hostingRepositoryForms.openRepository')}
              </Button>
            </ActionRequirement>
          </>
        ) : (
          <>
            <label>
              {t('ui.common.name')}
              <TextField
                ref={nameField}
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t('ui.inputExamples.projectName')}
              />
            </label>
            <div ref={targetFields}>
              <RepositoryCreationTarget
                connection={connection}
                creation={{ connectionId, name, namespace, projectKey, private: isPrivate }}
                onChange={(value) => {
                  setNamespace(value.namespace || '');
                  setProjectKey(value.projectKey);
                }}
                disabled={task.busy}
              />
            </div>
            <label>
              {t('ui.common.description')}
              <TextField as="textarea" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
            </label>
            <div className="hosting-form-options">
              <label className="hosting-checkbox">
                <input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />
                {t('ui.hostingRepositoryForms.private')}
              </label>
              {connection?.provider !== 'bitbucket-data-center' && (
                <label className="hosting-checkbox">
                  <input type="checkbox" checked={initializeReadme} onChange={(event) => setInitializeReadme(event.target.checked)} />
                  README
                </label>
              )}
            </div>
            {activeRepo && (
              <Button
                disabled={task.busy}
                onClick={() => {
                  onClose();
                  onPublish?.(connectionId || undefined);
                }}
              >
                {t('ui.hostingRepositoryForms.publishLocalRepository')}
              </Button>
            )}
            <ActionRequirement reason={!task.busy ? requirement : null} remedy={remedy}>
              <Button type="submit" variant="primary" icon={<Plus size={14} />} disabled={task.busy || Boolean(missingField)}>
                {t('ui.hostingRepositoryForms.createRepository')}
              </Button>
            </ActionRequirement>
          </>
        )}
        {task.busy && (
          <p className="hosting-notice" role="status">
            {t('ui.hostingRepositoryForms.preparing')}
          </p>
        )}
        {task.error && (
          <p className="hosting-error" role="alert">
            {task.error}
          </p>
        )}
      </form>
    </HostingDialog>
  );
}
