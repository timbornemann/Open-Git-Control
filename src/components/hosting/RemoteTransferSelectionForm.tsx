import { useState } from 'react';
import { FolderOpen, Settings2 } from 'lucide-react';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext, DialogMessage } from '@/components/DialogSections';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { redactGitCredentials } from '@/shared/git/redaction';
import type { RemoteSelectionMode } from '@/types/remoteTransfers';
import type { RemoteTransferSelection, RemoteTransferState } from './remoteTransferState';

export function RemoteTransferSelectionForm({
  state,
  tags,
  title,
  choose,
  onClose,
  openWorkspace,
  openConfiguration,
}: {
  state: RemoteTransferState;
  tags: string[];
  title: string;
  choose: (selection: RemoteTransferSelection, mode: RemoteSelectionMode) => void;
  onClose: () => void;
  openWorkspace: () => void;
  openConfiguration: () => void;
}) {
  const { t } = useI18n();
  const [selection, setSelection] = useState(state.selection);
  const [profileId, setProfileId] = useState(state.preferences.activeProfileId ?? '');
  const { intent, snapshot } = state;
  if (!snapshot || !intent) return null;
  const pushing = intent.mode === 'push';
  const noBranch = state.reason === 'no-branch';
  const blocked = !snapshot.remotes.length || noBranch;
  const actionLabels = intent.force
    ? {
        confirm: t('ui.remoteTransferSelectionForm.continueToReview'),
        secondary: t('ui.remoteTransferSelectionForm.saveAndContinue'),
      }
    : {
        confirm: intent.constrainedRemoteNames ? t('ui.remoteTransferSelectionForm.execute') : t('ui.remoteTransferSelectionForm.executeOnce'),
        secondary: t('ui.remoteTransferSelectionForm.saveAndExecute'),
      };
  const source = snapshot.remotes.find((remote) => remote.name === selection.selectedRemoteNames[0]);
  const chooseRemote = (remote: string) => {
    const branch =
      intent.mode === 'pull' && state.preferences.pullRemote === remote && state.preferences.pullBranches?.[snapshot.branch]
        ? state.preferences.pullBranches[snapshot.branch]
        : snapshot.upstream?.remote === remote
          ? snapshot.upstream.branch
          : snapshot.branch;
    setSelection({ ...selection, selectedRemoteNames: [remote], branch });
  };
  const valid =
    selection.selectedRemoteNames.length > 0 && (intent.mode === 'fetch' || Boolean(selection.branch)) && (!intent.selectTags || selection.tagNames.length > 0);
  const submit = (mode: RemoteSelectionMode) =>
    choose(pushing && !intent.constrainedRemoteNames ? { ...selection, profileId: profileId || null } : selection, mode);
  return (
    <DialogFrame
      open
      title={title}
      className="dialog-decision"
      onClose={onClose}
      closeOnBackdrop={false}
      cancelDisabled={state.busy}
      onConfirm={blocked ? undefined : () => submit('ask')}
      confirmLabel={actionLabels.confirm}
      confirmDisabled={!valid || state.busy}
      onSecondaryAction={blocked || intent.constrainedRemoteNames ? undefined : () => submit('remember')}
      secondaryActionLabel={actionLabels.secondary}
      secondaryActionDisabled={!valid || state.busy}
    >
      <DialogContext
        items={[
          { label: t('ui.common.repository'), value: intent.repoPath },
          { label: t('ui.remoteTransferSelectionForm.currentBranch'), value: snapshot.branch || 'HEAD' },
        ]}
      />
      {state.reason === 'selection-invalid' && <DialogMessage danger>{t('ui.remoteTransferSelectionForm.aRemoteOrAccountChangeInvalidatedThe')}</DialogMessage>}
      {blocked ? (
        <DialogMessage danger={noBranch}>
          {snapshot.remotes.length
            ? t('ui.remoteTransferSelectionForm.checkOutALocalBranchBeforePushing')
            : t('ui.remoteTransferSelectionForm.noRemotesConfiguredAddAConnectionOn')}
        </DialogMessage>
      ) : (
        <>
          {pushing && (
            <fieldset className="remote-transfer-options" disabled={state.busy}>
              <legend>{t('ui.remoteTransferSelectionForm.destinationRemotes')}</legend>
              {snapshot.remotes.map((remote) => (
                <label className="remote-transfer-option" key={remote.name}>
                  <input
                    type="checkbox"
                    checked={selection.selectedRemoteNames.includes(remote.name)}
                    disabled={Boolean(intent.constrainedRemoteNames)}
                    onChange={(event) => {
                      setProfileId('');
                      setSelection({
                        ...selection,
                        selectedRemoteNames: event.target.checked
                          ? [...selection.selectedRemoteNames, remote.name]
                          : selection.selectedRemoteNames.filter((name) => name !== remote.name),
                      });
                    }}
                  />
                  <span>
                    <strong>{remote.name}</strong>
                    {remote.pushUrls.map((url) => (
                      <small key={url}>{redactGitCredentials(url)}</small>
                    ))}
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <div className="remote-transfer-fields">
            {pushing && !intent.constrainedRemoteNames && (
              <label className="dialog-field">
                <span>{t('ui.remoteTransferSelectionForm.pushProfile')}</span>
                <select
                  disabled={state.busy}
                  value={profileId}
                  onChange={(event) => {
                    setProfileId(event.target.value);
                    const profile = state.preferences.profiles?.find((candidate) => candidate.id === event.target.value);
                    if (profile)
                      setSelection({
                        ...selection,
                        selectedRemoteNames: profile.remoteNames,
                        branch: snapshot.branch,
                        targetBranches: Object.fromEntries(
                          profile.remoteNames.map((name) => [name, profile.targetBranches?.[name] || profile.destinationBranch || snapshot.branch]),
                        ),
                      });
                    else
                      setSelection({
                        ...selection,
                        selectedRemoteNames: snapshot.defaultPushRemote
                          ? [snapshot.defaultPushRemote]
                          : snapshot.remotes.length === 1
                            ? [snapshot.remotes[0].name]
                            : [],
                        branch: snapshot.branch,
                        targetBranches: {},
                      });
                  }}
                >
                  <option value="">{t('ui.remoteTransferSelectionForm.oneTimeSelection')}</option>
                  {state.preferences.profiles?.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!pushing && (
              <label className="dialog-field">
                <span>{intent.mode === 'pull' ? t('ui.remoteTransferSelectionForm.pullRemote') : t('ui.remoteTransferSelectionForm.fetchRemote')}</span>
                <select disabled={state.busy} value={selection.selectedRemoteNames[0] ?? ''} onChange={(event) => chooseRemote(event.target.value)}>
                  <option value="">{t('ui.remoteTransferSelectionForm.selectSource')}</option>
                  {snapshot.remotes.map((remote) => (
                    <option key={remote.name}>{remote.name}</option>
                  ))}
                </select>
                {source?.fetchUrls.map((url) => (
                  <small key={url}>{redactGitCredentials(url)}</small>
                ))}
              </label>
            )}
            {intent.mode !== 'fetch' && (
              <label className="dialog-field">
                <span>{pushing ? t('ui.remoteTransferSelectionForm.destinationBranch') : t('ui.remoteTransferSelectionForm.remoteBranch')}</span>
                <input
                  value={selection.branch}
                  disabled={state.busy || Boolean(intent.destinationBranch)}
                  onChange={(event) => {
                    setProfileId('');
                    setSelection({ ...selection, branch: event.target.value });
                  }}
                />
              </label>
            )}
            {pushing &&
              !intent.constrainedRemoteNames &&
              selection.selectedRemoteNames.map((name) => (
                <label className="dialog-field" key={name}>
                  <span>{t('ui.remoteTransferSelectionForm.destinationBranchForName', { name })}</span>
                  <input
                    disabled={state.busy}
                    value={selection.targetBranches[name] ?? ''}
                    placeholder={selection.branch}
                    onChange={(event) => {
                      setProfileId('');
                      setSelection({ ...selection, targetBranches: { ...selection.targetBranches, [name]: event.target.value } });
                    }}
                  />
                </label>
              ))}
          </div>
          {intent.selectTags && (
            <fieldset className="remote-transfer-options" disabled={state.busy}>
              <legend>{t('ui.remoteTransferSelectionForm.explicitlySelectTags')}</legend>
              {tags.map((tag) => (
                <label className="remote-transfer-option" key={tag}>
                  <input
                    type="checkbox"
                    checked={selection.tagNames.includes(tag)}
                    onChange={(event) =>
                      setSelection({
                        ...selection,
                        tagNames: event.target.checked ? [...selection.tagNames, tag] : selection.tagNames.filter((name) => name !== tag),
                      })
                    }
                  />
                  {tag}
                </label>
              ))}
            </fieldset>
          )}
        </>
      )}
      <div className="hosting-header-actions">
        {noBranch && (
          <Button variant="ghost" icon={<FolderOpen size={13} aria-hidden="true" />} onClick={openWorkspace}>
            {t('ui.remoteTransferPanel.openWorkspace')}
          </Button>
        )}
        <Button variant="ghost" icon={<Settings2 size={13} aria-hidden="true" />} disabled={state.busy} onClick={openConfiguration}>
          {t('ui.remoteTransferPanel.openRemoteConfiguration')}
        </Button>
      </div>
    </DialogFrame>
  );
}
