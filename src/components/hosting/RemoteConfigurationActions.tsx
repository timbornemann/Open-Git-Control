import { ArrowDownToLine, Download, Upload } from 'lucide-react';
import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import type { GitPullConfigurationDto, GitRemoteSnapshotDto, RemotePreferences, RemoteSelectionMode, RemoteTransferAction } from '@/types/remoteTransfers';
import { getRemoteTransferDefaults, resolveRemoteTransferSelection } from '@/utils/remoteTransferSelection';
import { RemotePullStrategy } from './RemotePullStrategy';

type Props = {
  snapshot: GitRemoteSnapshotDto;
  preferences: RemotePreferences;
  update: (next: RemotePreferences) => void;
  disabled: boolean;
  selected: string[];
  activeProfileName?: string;
  pullConfiguration: GitPullConfigurationDto | null;
};

export function RemoteConfigurationActions({ snapshot, preferences, update, disabled, selected, activeProfileName, pullConfiguration }: Props) {
  const { t } = useI18n();
  const soleRemote = snapshot.remotes.length === 1 ? snapshot.remotes[0] : null;
  const fetchDefaults = getRemoteTransferDefaults('fetch', snapshot, preferences);
  const pullDefaults = getRemoteTransferDefaults('pull', snapshot, preferences);
  const pushDefaults = resolveRemoteTransferSelection('push', snapshot, preferences);
  const defaultSource = (action: 'fetch' | 'pull') =>
    getRemoteTransferDefaults(action, snapshot, { ...preferences, [action === 'fetch' ? 'fetchRemote' : 'pullRemote']: undefined }).remote;
  const sourceIsMissing = (action: 'fetch' | 'pull') => {
    const name = action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote;
    return Boolean(name && !snapshot.remotes.some((remote) => remote.name === name));
  };
  const pushTargetIsMissing = selected.some((name) => !snapshot.remotes.some((remote) => remote.name === name));
  const mode = (action: RemoteTransferAction) => (
    <label>
      {t('ui.remoteConfigurationActions.targetSelectionWhenStarting')}
      <select
        aria-label={t('ui.remoteConfigurationActions.actionSelectionMode', { action })}
        disabled={disabled}
        value={preferences.selectionModes?.[action] ?? 'ask'}
        onChange={(event) => update({ ...preferences, selectionModes: { ...preferences.selectionModes, [action]: event.target.value as RemoteSelectionMode } })}
      >
        <option value="ask">{t('ui.remoteConfigurationActions.askBeforeEveryTransfer')}</option>
        <option value="remember">{t('ui.remoteConfigurationActions.useThisSelectionDirectly')}</option>
      </select>
    </label>
  );
  const source = (action: 'fetch' | 'pull') => (
    <label>
      {action === 'fetch' ? t('ui.remoteConfigurationActions.whichRemoteToDownloadFrom') : t('ui.remoteConfigurationActions.whichRemoteToPullFrom')}
      <select
        aria-label={action === 'fetch' ? t('ui.remoteConfigurationActions.fetchSource') : t('ui.remoteConfigurationActions.pullSource')}
        disabled={disabled}
        value={(action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote) ?? ''}
        onChange={(event) =>
          update({
            ...preferences,
            [action === 'fetch' ? 'fetchRemote' : 'pullRemote']: event.target.value || undefined,
            ...(action === 'pull' && preferences.pullRemote !== event.target.value ? { pullBranches: undefined } : {}),
          })
        }
      >
        <option value="">
          {action === 'pull' && preferences.fetchRemote ? t('ui.remoteConfigurationActions.useFetchSource') : t('ui.remoteConfigurationActions.gitDefault')}
          {defaultSource(action) ? ` (${defaultSource(action)})` : ''}
        </option>
        {(action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote) &&
          !snapshot.remotes.some((remote) => remote.name === (action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote)) && (
            <option value={action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote}>
              {action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote} · {t('ui.remoteConfigurationActions.noLongerAvailable')}
            </option>
          )}
        {snapshot.remotes.map((remote) => (
          <option value={remote.name} key={remote.name}>
            {remote.name} · {remote.fetchUrls[0]}
          </option>
        ))}
      </select>
    </label>
  );
  const behavior = (action: RemoteTransferAction) =>
    soleRemote || preferences.selectionModes?.[action] === 'remember'
      ? t('ui.remoteConfigurationActions.startsDirectlyWithThisSelection')
      : t('ui.remoteConfigurationActions.asksBeforeStartingThisSelectionIsA');
  return (
    <>
      <h2>{t('ui.remoteConfigurationActions.synchronization')}</h2>
      <p>
        {soleRemote
          ? t('ui.remoteConfigurationActions.onlyNameIsConfiguredAllThreeActions', { name: soleRemote.name })
          : t('ui.remoteConfigurationActions.firstChooseASourceOrTargetsThen')}
      </p>
      <div className="remote-configuration__rules">
        <section className="remote-configuration__rule" aria-labelledby="remote-fetch-title">
          <div className="remote-configuration__rule-description">
            <h3 id="remote-fetch-title">
              <Download size={16} aria-hidden="true" />
              <RichMessage
                messageKey="ui.remoteConfigurationActions.fetch"
                values={{ description: <span>{t('ui.remoteConfigurationActions.download')}</span> }}
              />
            </h3>
            <p>{t('ui.remoteConfigurationActions.downloadsTheServerStateForInspectionYour')}</p>
          </div>
          <fieldset disabled={disabled} aria-label={t('ui.remoteConfigurationActions.fetch2')}>
            {soleRemote && !sourceIsMissing('fetch') ? (
              <p className="remote-configuration__destination">
                <strong>{soleRemote.name}</strong>
                <small>{soleRemote.fetchUrls[0]}</small>
              </p>
            ) : (
              <div className="remote-configuration__fields">
                {source('fetch')}
                {mode('fetch')}
              </div>
            )}
            <p className="remote-configuration__effect">
              <strong>
                {t('ui.common.labelValue', {
                  label: t('ui.remoteConfigurationActions.nextFetch'),
                  value: fetchDefaults.remote || t('ui.remoteConfigurationActions.chooseASource'),
                })}
              </strong>
              <small>{behavior('fetch')}</small>
            </p>
            <small>
              {preferences.selectionModes?.fetch === 'remember'
                ? t('ui.remoteConfigurationActions.backgroundFetchUsesTheSavedSourceWithout')
                : t('ui.remoteConfigurationActions.backgroundFetchKeepsUsingTheGitDefault')}
            </small>
          </fieldset>
        </section>
        <section className="remote-configuration__rule" aria-labelledby="remote-pull-title">
          <div className="remote-configuration__rule-description">
            <h3 id="remote-pull-title">
              <ArrowDownToLine size={16} aria-hidden="true" />
              <RichMessage
                messageKey="ui.remoteConfigurationActions.pull"
                values={{ description: <span>{t('ui.remoteConfigurationActions.integrate')}</span> }}
              />
            </h3>
            <p>{t('ui.remoteConfigurationActions.downloadsChangesAndIntegratesThemIntoYour')}</p>
          </div>
          <fieldset disabled={disabled} aria-label={t('ui.remoteConfigurationActions.pull2')}>
            {soleRemote && !sourceIsMissing('pull') ? (
              <p className="remote-configuration__destination">
                <strong>
                  {soleRemote.name}/{pullDefaults.branch || t('utils.display.noValue')}
                </strong>
              </p>
            ) : (
              <div className="remote-configuration__fields">
                {source('pull')}
                {mode('pull')}
              </div>
            )}
            <RemotePullStrategy
              preferences={preferences}
              configuration={pullConfiguration?.branch === snapshot.branch ? pullConfiguration : null}
              update={update}
              disabled={disabled}
            />
            <p className="remote-configuration__effect">
              <strong>
                {t('ui.common.labelValue', {
                  label: t('ui.remoteConfigurationActions.nextPull'),
                  value: pullDefaults.remote
                    ? `${pullDefaults.remote}/${pullDefaults.branch || t('utils.display.noValue')} → ${snapshot.branch || 'HEAD'}`
                    : t('ui.remoteConfigurationActions.chooseASource'),
                })}
              </strong>
              <small>{behavior('pull')}</small>
            </p>
          </fieldset>
        </section>
        <section className="remote-configuration__rule" aria-labelledby="remote-push-title">
          <div className="remote-configuration__rule-description">
            <h3 id="remote-push-title">
              <Upload size={16} aria-hidden="true" />
              <RichMessage messageKey="ui.remoteConfigurationActions.push" values={{ description: <span>{t('ui.remoteConfigurationActions.upload')}</span> }} />
            </h3>
            <p>{t('ui.remoteConfigurationActions.publishesYourLocalCommitsChooseMultipleTargets')}</p>
          </div>
          <fieldset disabled={disabled} aria-label={t('ui.remoteConfigurationActions.push2')}>
            {soleRemote && !pushTargetIsMissing ? (
              <p className="remote-configuration__destination">
                <strong>
                  {soleRemote.name}/{pushDefaults.targetBranches[soleRemote.name] || snapshot.branch || t('utils.display.noValue')}
                </strong>
                <small>{soleRemote.pushUrls.join('\n')}</small>
              </p>
            ) : (
              <div className="remote-configuration__targets">
                {snapshot.remotes.map((remote) => (
                  <label key={remote.name} className="hosting-checkbox remote-configuration__target">
                    <input
                      type="checkbox"
                      aria-label={t('ui.remoteConfigurationActions.pushTargetName', { name: remote.name })}
                      checked={selected.includes(remote.name)}
                      onChange={(event) =>
                        update({
                          ...preferences,
                          pushRemotes: event.target.checked ? [...selected, remote.name] : selected.filter((name) => name !== remote.name),
                        })
                      }
                    />
                    <span>
                      <strong>{remote.name}</strong>
                      <small>
                        {remote.pushUrls[0]}
                        {remote.pushUrls.length > 1 ? t('ui.remoteConfigurationActions.pushUrlsCountPushUrls', { pushUrlsCount: remote.pushUrls.length }) : ''}
                      </small>
                    </span>
                  </label>
                ))}
                {selected
                  .filter((name) => !snapshot.remotes.some((remote) => remote.name === name))
                  .map((name) => (
                    <label key={name} className="hosting-checkbox">
                      <input type="checkbox" checked onChange={() => update({ ...preferences, pushRemotes: selected.filter((target) => target !== name) })} />
                      {t('ui.remoteConfigurationActions.unavailableRemote', { name })}
                    </label>
                  ))}
              </div>
            )}
            {!soleRemote && mode('push')}
            <p className="remote-configuration__effect">
              <strong>
                {t('ui.common.labelValue', {
                  label: t('ui.remoteConfigurationActions.nextPush'),
                  value: selected.length
                    ? selected
                        .map(
                          (name) =>
                            `${snapshot.branch || 'HEAD'} → ${name}/${pushDefaults.targetBranches[name] || snapshot.branch || t('utils.display.noValue')}`,
                        )
                        .join(' · ')
                    : t('ui.remoteConfigurationActions.chooseAtLeastOneTarget'),
                })}
              </strong>
              <small>{behavior('push')}</small>
            </p>
            {activeProfileName && <small>{t('ui.remoteConfigurationActions.activeProfileName', { name: activeProfileName ?? '' })}</small>}
            <small>{t('ui.remoteConfigurationActions.tagsAreSelectedSeparatelyPushingToA')}</small>
          </fieldset>
        </section>
      </div>
    </>
  );
}
