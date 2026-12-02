import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import { hostingClient } from '@/services/hostingClient';
import type { HostedRepository, HostedRepositoryRef, HostingChangeRequest } from '@/types/hostingDtos';
import { HostingRepositoryPicker } from './HostingRepositoryPicker';
import { useHostingTask } from './useHostingTask';

export type HostingChangeRequestDraft = { title: string; body: string; sourceBranch: string; targetBranch: string; target?: HostedRepositoryRef };

export function HostingCreateChangeRequest({
  repository,
  initialDraft,
  onCreated,
}: {
  repository: HostedRepository;
  initialDraft: HostingChangeRequestDraft;
  onCreated(change: HostingChangeRequest): void;
}) {
  const { t } = useI18n();
  const task = useHostingTask(`create/${repository.ref.connectionId}/${repository.ref.repositoryId}`);
  const [target, setTarget] = useState(initialDraft.target || repository.ref);
  const [source, setSource] = useState(repository.ref);
  const [draft, setDraft] = useState(initialDraft);
  const change = (key: keyof HostingChangeRequestDraft, value: string) => setDraft((previous) => ({ ...previous, [key]: value }));
  const resolve = async (url: string) => {
    const resolved = await hostingClient.request('resolveRepository', { connectionId: repository.ref.connectionId, url });
    if (!resolved) throw new Error(t('ui.hostingCreateChangeRequest.repositoryDoesNotBelongToThisServer'));
    return resolved.ref;
  };
  return (
    <form
      className="hosting-form"
      onSubmit={(event) => {
        event.preventDefault();
        void task.run(
          () =>
            hostingClient.request('createChangeRequest', {
              repository: target,
              source,
              title: draft.title,
              body: draft.body,
              sourceBranch: draft.sourceBranch,
              targetBranch: draft.targetBranch,
            }),
          (created) => {
            setDraft((value) => ({ ...value, title: '', body: '' }));
            onCreated(created);
          },
        );
      }}
    >
      <div className="hosting-form-grid">
        <HostingRepositoryPicker
          label={t('ui.hostingCreateChangeRequest.sourceRepository')}
          selected={source}
          defaultUrl={repository.htmlUrl}
          busy={task.busy}
          onResolve={(url) => void task.run(() => resolve(url), setSource)}
        />
        <HostingRepositoryPicker
          label={t('ui.hostingCreateChangeRequest.targetRepository')}
          selected={target}
          defaultUrl={repository.htmlUrl}
          busy={task.busy}
          onResolve={(url) => void task.run(() => resolve(url), setTarget)}
        >
          {repository.parent && (
            <Button type="button" onClick={() => setTarget(repository.parent!)}>
              {t('ui.hostingCreateChangeRequest.parentRepository')}
            </Button>
          )}
        </HostingRepositoryPicker>
      </div>
      <div className="hosting-form-grid">
        <label>
          {t('ui.hostingCreateChangeRequest.sourceBranch')}
          <TextField required value={draft.sourceBranch} onChange={(e) => change('sourceBranch', e.target.value)} />
        </label>
        <label>
          {t('ui.hostingCreateChangeRequest.targetBranch')}
          <TextField required value={draft.targetBranch} onChange={(e) => change('targetBranch', e.target.value)} />
        </label>
      </div>
      <label>
        {t('ui.hostingCreateChangeRequest.title')}
        <TextField required value={draft.title} onChange={(e) => change('title', e.target.value)} />
      </label>
      <label>
        {t('ui.common.description')}
        <TextField as="textarea" value={draft.body} onChange={(e) => change('body', e.target.value)} />
      </label>
      {task.error && (
        <p className="hosting-error" role="alert">
          {task.error}
        </p>
      )}
      <Button type="submit" variant="primary" disabled={task.busy}>
        {task.busy ? t('ui.hostingCreateChangeRequest.creating') : t('ui.hostingCreateChangeRequest.create')}
      </Button>
    </form>
  );
}
