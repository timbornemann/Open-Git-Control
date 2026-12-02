import { useState } from 'react';
import { useI18n } from '@/i18n';
import type { RemoteSelectionMode } from '@/types/remoteTransfers';
import type { RemoteTransferSelection, RemoteTransferState } from './remoteTransferState';

export function RemoteTransferSelectionForm({
  state,
  tags,
  choose,
}: {
  state: RemoteTransferState;
  tags: string[];
  choose: (selection: RemoteTransferSelection, mode: RemoteSelectionMode) => void;
}) {
  const { t } = useI18n();
  const [selection, setSelection] = useState(state.selection);
  const [profileId, setProfileId] = useState(state.preferences.activeProfileId ?? '');
  const { intent, snapshot } = state;
  if (!snapshot || !intent || !snapshot.remotes.length) return <p>{t('ui.remoteTransferSelectionForm.noRemotesConfiguredAddAConnectionOn')}</p>;
  const pushing = intent.mode === 'push';
  if (state.reason === 'no-branch') return <p className="hosting-error">{t('ui.remoteTransferSelectionForm.checkOutALocalBranchBeforePushing')}</p>;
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
  return (
    <div className="hosting-form">
      <p>
        {t('ui.remoteTransferSelectionForm.currentBranch')} <strong>{snapshot.branch || 'HEAD'}</strong>
      </p>
      {state.reason === 'selection-invalid' && <p className="hosting-error">{t('ui.remoteTransferSelectionForm.aRemoteOrAccountChangeInvalidatedThe')}</p>}
      {pushing ? (
        <>
          {snapshot.remotes.map((remote) => (
            <label className="hosting-checkbox" key={remote.name}>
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
                  <small key={url}>{url}</small>
                ))}
              </span>
            </label>
          ))}
          {!intent.constrainedRemoteNames && (
            <label>
              {t('ui.remoteTransferSelectionForm.pushProfile')}
              <select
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
        </>
      ) : (
        <label>
          {intent.mode === 'pull' ? t('ui.remoteTransferSelectionForm.pullRemote') : t('ui.remoteTransferSelectionForm.fetchRemote')}
          <select value={selection.selectedRemoteNames[0] ?? ''} onChange={(event) => chooseRemote(event.target.value)}>
            <option value="">{t('ui.remoteTransferSelectionForm.selectSource')}</option>
            {snapshot.remotes.map((remote) => (
              <option key={remote.name}>{remote.name}</option>
            ))}
          </select>
        </label>
      )}
      {intent.mode !== 'fetch' && (
        <label>
          {pushing ? t('ui.remoteTransferSelectionForm.destinationBranch') : t('ui.remoteTransferSelectionForm.remoteBranch')}
          <input
            value={selection.branch}
            disabled={Boolean(intent.destinationBranch)}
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
          <label key={name}>
            {t('ui.remoteTransferSelectionForm.destinationBranchForName', { name })}
            <input
              value={selection.targetBranches[name] ?? ''}
              placeholder={selection.branch}
              onChange={(event) => {
                setProfileId('');
                setSelection({ ...selection, targetBranches: { ...selection.targetBranches, [name]: event.target.value } });
              }}
            />
          </label>
        ))}
      {intent.selectTags && (
        <fieldset>
          <legend>{t('ui.remoteTransferSelectionForm.explicitlySelectTags')}</legend>
          {tags.map((tag) => (
            <label className="hosting-checkbox" key={tag}>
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
      <div className="hosting-actions">
        {intent.constrainedRemoteNames ? (
          <button disabled={!valid || state.busy} onClick={() => choose(selection, 'ask')}>
            {t('ui.remoteTransferSelectionForm.execute')}
          </button>
        ) : (
          <>
            <button disabled={!valid || state.busy} onClick={() => choose({ ...selection, ...(pushing ? { profileId: profileId || null } : {}) }, 'remember')}>
              {t('ui.remoteTransferSelectionForm.saveAndExecute')}
            </button>
            <button disabled={!valid || state.busy} onClick={() => choose({ ...selection, ...(pushing ? { profileId: profileId || null } : {}) }, 'ask')}>
              {t('ui.remoteTransferSelectionForm.askEveryTime')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
