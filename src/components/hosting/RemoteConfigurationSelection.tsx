import type { CatalogTranslateFn } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { useI18n } from '@/i18n';
import type { GitPullConfigurationDto, GitRemoteSnapshotDto, RemotePreferences } from '@/types/remoteTransfers';
import { getRemoteTransferDefaults } from '@/utils/remoteTransferSelection';
import { RemoteConfigurationActions } from './RemoteConfigurationActions';
import { RemoteBranchTracking } from './RemoteBranchTracking';
import { Button } from '@/components/ui/Button';
import { remoteConfigurationPushTargets } from './remoteConfigurationValidation';

type Props = {
  snapshot: GitRemoteSnapshotDto;
  preferences: RemotePreferences;
  pullConfiguration: GitPullConfigurationDto | null;
  update: (next: RemotePreferences) => void;
  disabled: boolean;
  setUpstream: (remote: string, branch: string) => void;
};
function profileRequirement(selected: string[], name: string, t: CatalogTranslateFn) {
  if (!selected.length) return t('ui.remoteConfigurationSelection.chooseAtLeastOnePushTargetFor');
  if (!name.trim()) return t('ui.remoteConfigurationSelection.enterANameForThePushProfile');
  return null;
}
export function RemoteConfigurationSelection({ snapshot, preferences, pullConfiguration, update, disabled, setUpstream }: Props) {
  const { t, locale } = useI18n();
  const [profileName, setProfileName] = useState(preferences.profiles?.find((profile) => profile.id === preferences.activeProfileId)?.name ?? '');
  const activeProfile = preferences.profiles?.find((profile) => profile.id === preferences.activeProfileId);
  useEffect(() => {
    setProfileName(activeProfile?.name ?? '');
  }, [activeProfile?.id, activeProfile?.name]);
  const [mappingBranch, setMappingBranch] = useState(snapshot.branch);
  const profileField = useRef<HTMLInputElement>(null);
  const pullDefaults = getRemoteTransferDefaults('pull', snapshot, preferences);
  const selected = remoteConfigurationPushTargets(snapshot, preferences);
  const pullBranch = preferences.pullBranches?.[mappingBranch] ?? '';
  const pushBranches = preferences.pushBranches?.[mappingBranch] ?? {};
  const upstreamBranch = pullDefaults.branch || snapshot.branch;
  return (
    <>
      <section className="remote-configuration__section">
        <RemoteConfigurationActions
          snapshot={snapshot}
          preferences={preferences}
          pullConfiguration={pullConfiguration}
          update={update}
          disabled={disabled}
          selected={selected}
          activeProfileName={activeProfile?.name}
        />
      </section>
      <section id="remote-branches" className="remote-configuration__section">
        <h2>{t('ui.remoteConfigurationSelection.branchMappingsAndTracking')}</h2>
        <p>{t('ui.remoteConfigurationSelection.optionalChangeTheseOnlyWhenARemote')}</p>
        <p>{t('ui.remoteConfigurationSelection.emptyFieldsUseGitDefaultsPullUses')}</p>
        <div className="remote-configuration__fields">
          <label>
            {t('ui.remoteConfigurationSelection.localBranch')}
            <input
              className="ui-field ui-field--sm"
              aria-label={t('ui.remoteConfigurationSelection.localBranch')}
              value={mappingBranch}
              disabled={disabled}
              onChange={(event) => setMappingBranch(event.target.value)}
              list="remote-config-mapping-branches"
            />
          </label>
          <datalist id="remote-config-mapping-branches">
            {[...new Set([snapshot.branch, ...Object.keys(preferences.pullBranches ?? {}), ...Object.keys(preferences.pushBranches ?? {})])]
              .filter(Boolean)
              .map((branch) => (
                <option key={branch} value={branch} />
              ))}
          </datalist>
          <label>
            {t('ui.remoteConfigurationSelection.pullBranchOnTheSelectedSource')}
            <input
              className="ui-field ui-field--sm"
              disabled={disabled || !mappingBranch}
              value={pullBranch}
              placeholder={mappingBranch === snapshot.branch ? pullDefaults.branch : mappingBranch}
              onChange={(event) => {
                const mappings = { ...preferences.pullBranches };
                if (event.target.value) mappings[mappingBranch] = event.target.value;
                else delete mappings[mappingBranch];
                update({ ...preferences, pullRemote: pullDefaults.remote, pullBranches: mappings });
              }}
            />
          </label>
          {selected.map((name) => (
            <label key={name}>
              {t('ui.remoteConfigurationSelection.pushBranchOnName', { name })}
              <input
                className="ui-field ui-field--sm"
                disabled={disabled || !mappingBranch}
                value={pushBranches[name] ?? ''}
                placeholder={mappingBranch}
                onChange={(event) => {
                  const targets = { ...pushBranches };
                  if (event.target.value) targets[name] = event.target.value;
                  else delete targets[name];
                  update({ ...preferences, pushBranches: { ...preferences.pushBranches, [mappingBranch]: targets } });
                }}
              />
            </label>
          ))}
        </div>
        <RemoteBranchTracking snapshot={snapshot} remote={pullDefaults.remote} targetBranch={upstreamBranch} disabled={disabled} setUpstream={setUpstream} />
      </section>
      <section id="remote-profiles" className="remote-configuration__section">
        <h2>
          {preferences.profiles?.length
            ? t('ui.common.labelCount', { label: t('ui.remoteConfigurationSelection.pushProfiles'), count: preferences.profiles.length.toLocaleString(locale) })
            : t('ui.remoteConfigurationSelection.pushProfiles')}
        </h2>
        <p>{t('ui.remoteConfigurationSelection.profilesSaveTargetsAndBranchMappingsTags')}</p>
        <label>
          {t('ui.remoteConfigurationSelection.activeProfile')}
          <select
            disabled={disabled}
            value={preferences.activeProfileId ?? ''}
            onChange={(event) => {
              const profile = preferences.profiles?.find((candidate) => candidate.id === event.target.value);
              setProfileName(profile?.name ?? '');
              update({
                ...preferences,
                activeProfileId: profile?.id,
                ...(profile
                  ? {
                      pushRemotes: profile.remoteNames,
                      pushBranches: {
                        ...preferences.pushBranches,
                        [snapshot.branch]:
                          profile.targetBranches ?? Object.fromEntries(profile.remoteNames.map((name) => [name, profile.destinationBranch || snapshot.branch])),
                      },
                    }
                  : {}),
              });
            }}
          >
            <option value="">{t('ui.remoteConfigurationSelection.noProfile')}</option>
            {preferences.profiles?.map((profile) => (
              <option key={profile.id} value={profile.id}>
                {profile.name}
              </option>
            ))}
          </select>
        </label>
        <div className="hosting-actions">
          <input
            className="ui-field ui-field--sm"
            ref={profileField}
            aria-label={t('ui.remoteConfigurationSelection.profileName')}
            placeholder={t('ui.remoteConfigurationSelection.profileName')}
            value={profileName}
            onChange={(event) => setProfileName(event.target.value)}
            disabled={disabled}
          />
          <ActionRequirement
            reason={disabled ? null : profileRequirement(selected, profileName, t)}
            remedy={!profileName.trim() ? { label: t('ui.remoteConfigurationSelection.nameProfile'), onClick: () => profileField.current?.focus() } : undefined}
          >
            <Button
              type="button"
              disabled={disabled || !profileName.trim() || !selected.length}
              onClick={() => {
                const profile = {
                  id: crypto.randomUUID(),
                  name: profileName.trim(),
                  remoteNames: [...selected],
                  targetBranches: { ...(preferences.pushBranches?.[snapshot.branch] ?? {}) },
                };
                update({ ...preferences, profiles: [...(preferences.profiles ?? []), profile], activeProfileId: profile.id });
                setProfileName('');
              }}
            >
              {t('ui.remoteConfigurationSelection.addSelectionAsProfile')}
            </Button>
          </ActionRequirement>
          <Button
            type="button"
            disabled={disabled || !preferences.activeProfileId || !profileName.trim() || !selected.length}
            onClick={() =>
              update({
                ...preferences,
                profiles: preferences.profiles?.map((profile) =>
                  profile.id === preferences.activeProfileId
                    ? {
                        id: profile.id,
                        name: profileName.trim(),
                        remoteNames: [...selected],
                        targetBranches: { ...(preferences.pushBranches?.[snapshot.branch] ?? {}) },
                      }
                    : profile,
                ),
              })
            }
          >
            {t('ui.remoteConfigurationSelection.updateProfile')}
          </Button>
          <Button
            type="button"
            disabled={disabled || !preferences.activeProfileId}
            onClick={() =>
              update({
                ...preferences,
                profiles: preferences.profiles?.filter((profile) => profile.id !== preferences.activeProfileId),
                activeProfileId: undefined,
              })
            }
          >
            {t('ui.remoteConfigurationSelection.removeProfile')}
          </Button>
        </div>
      </section>
    </>
  );
}
