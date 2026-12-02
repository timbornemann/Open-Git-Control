import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import type { GitRemoteDto, GitRemoteSnapshotDto } from '@/types/remoteTransfers';
import type { transferClient } from '@/services/hostingClient';
import type { useHostingTask } from './useHostingTask';

type Props = {
  remote: GitRemoteDto;
  snapshot: GitRemoteSnapshotDto;
  task: ReturnType<typeof useHostingTask>;
  edit: (action: 'remove' | 'rename' | 'set-url', name: string, value?: string) => Promise<GitRemoteSnapshotDto | undefined>;
  request: typeof transferClient.request;
  repoPath: string;
  reload: () => Promise<void>;
  onRenamed: (name: string) => void;
};

export function RemoteAddressEditor({ remote, snapshot, task, edit, request, repoPath, reload, onRenamed }: Props) {
  const { t } = useI18n();
  const [name, setName] = useState(remote.name);
  const originalUrl = remote.fetchUrls[0] ?? '';
  const originalPush = remote.pushUrls.length === 1 && remote.pushUrls[0] === originalUrl ? '' : remote.pushUrls.join('\n');
  const [url, setUrl] = useState(originalUrl);
  const [push, setPush] = useState(originalPush);
  const changed = Boolean(url.trim()) && (url.trim() !== originalUrl || push !== originalPush);
  const duplicate = name.trim() !== remote.name && snapshot.remotes.some((entry) => entry.name === name.trim());
  return (
    <>
      <form
        className="remote-configuration__rename"
        onSubmit={(event) => {
          event.preventDefault();
          if (task.busy || duplicate || !name.trim() || name.trim() === remote.name) return;
          void edit('rename', remote.name, name.trim()).then((next) => {
            if (next) onRenamed(name.trim());
          });
        }}
      >
        <label>
          {t('ui.remoteAddressEditor.remoteName')}
          <TextField
            required
            aria-label={t('ui.remoteAddressEditor.nameFor', { name: remote.name })}
            value={name}
            disabled={task.busy}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={task.busy || duplicate || !name.trim() || name.trim() === remote.name}>
          {t('ui.remoteAddressEditor.rename')}
        </Button>
        {duplicate && <small>{t('ui.remoteAddressEditor.thisNameIsAlreadyInUse')}</small>}
      </form>
      <form
        className="remote-configuration__form"
        aria-label={t('ui.remoteAddressEditor.addressesFor', { name: remote.name })}
        onSubmit={(event) => {
          event.preventDefault();
          if (task.busy || !changed) return;
          if (push === originalPush) {
            void edit('set-url', remote.name, url.trim());
            return;
          }
          const pushUrls = push
            .split(/\r?\n/)
            .map((value) => value.trim())
            .filter(Boolean);
          void task.run(async () => {
            await request('editRemote', {
              repoPath,
              mutation: { action: 'set-url', name: remote.name, ...(url.trim() !== originalUrl ? { url: url.trim() } : {}), pushUrls },
            });
            await reload();
          });
        }}
      >
        <label>
          {t('ui.remoteAddressEditor.repositoryAddress')}
          <TextField
            required
            aria-label={t('ui.remoteAddressEditor.fetchUrlFor', { name: remote.name })}
            value={url}
            disabled={task.busy}
            onChange={(event) => setUrl(event.target.value)}
          />
          <small>{t('ui.remoteAddressEditor.httpsOrSshCloneUrlForFetch')}</small>
        </label>
        {remote.fetchUrls.length > 1 && (
          <p className="remote-configuration__endpoint-url">
            {t('ui.remoteAddressEditor.additionalFetchUrls', { urls: remote.fetchUrls.slice(1).join(' · ') })}
          </p>
        )}
        <label>
          {t('ui.remoteAddressEditor.differentPushAddressesOptional')}
          <TextField
            as="textarea"
            aria-label={t('ui.remoteAddressEditor.pushUrlsFor', { name: remote.name })}
            value={push}
            rows={2}
            disabled={task.busy}
            placeholder={url}
            onChange={(event) => setPush(event.target.value)}
          />
          <small>{t('ui.remoteAddressEditor.leaveEmptyToUseTheRepositoryAddress')}</small>
        </label>
        <div className="hosting-actions">
          <Button type="submit" disabled={task.busy || !changed}>
            {t('ui.remoteAddressEditor.applyAddresses')}
          </Button>
          <small>{t('ui.remoteAddressEditor.appliesImmediatelyToThisRepositoryDoesNot')}</small>
        </div>
      </form>
    </>
  );
}
