import type { CatalogTranslateFn } from '@/i18n';
import type { GitRemoteSnapshotDto, RemotePreferences, RemoteTransferAction } from '@/types/remoteTransfers';
import { getRemoteTransferDefaults } from '@/utils/remoteTransferSelection';

/** Keep unavailable selections visible so editing the page cannot silently drop a backup target. */
export function remoteConfigurationPushTargets(snapshot: GitRemoteSnapshotDto, preferences: RemotePreferences): string[] {
  const profile = preferences.profiles?.find((candidate) => candidate.id === preferences.activeProfileId);
  const configured = preferences.pushRemotes ?? profile?.remoteNames;
  if (configured?.some((name) => !snapshot.remotes.some((remote) => remote.name === name))) return configured;
  const defaults = getRemoteTransferDefaults('push', snapshot, preferences).selectedRemoteNames;
  return snapshot.remotes.length === 1 ? defaults : (configured ?? defaults);
}

/** Explain incomplete choices before Save; the main process still verifies every persisted endpoint. */
export function remoteConfigurationIssue(snapshot: GitRemoteSnapshotDto, preferences: RemotePreferences, t: CatalogTranslateFn): string | null {
  for (const action of ['fetch', 'pull', 'push'] satisfies RemoteTransferAction[]) {
    const names =
      action === 'push'
        ? (preferences.pushRemotes ?? preferences.profiles?.find((profile) => profile.id === preferences.activeProfileId)?.remoteNames ?? [])
        : [action === 'fetch' ? preferences.fetchRemote : preferences.pullRemote].filter((name): name is string => Boolean(name));
    const missing = names.find((name) => !snapshot.remotes.some((remote) => remote.name === name));
    if (missing) return t('ui.remoteConfigurationValidation.theActionTargetMissingIsNoLonger', { action, missing });
    if (preferences.selectionModes?.[action] === 'remember' && !getRemoteTransferDefaults(action, snapshot, preferences).selectedRemoteNames.length) {
      return action === 'push'
        ? t('ui.remoteConfigurationValidation.chooseAtLeastOnePushTargetTo')
        : t('ui.remoteConfigurationValidation.chooseAActionSourceToUseAction', { action });
    }
  }
  return null;
}
