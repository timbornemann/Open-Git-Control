import { createLanguageTranslations } from '@/i18nCore';
import { expect, it } from 'vitest';
import type { GitRemoteSnapshotDto, RemotePreferences } from '@/types/remoteTransfers';
import { remoteConfigurationIssue, remoteConfigurationPushTargets } from './remoteConfigurationValidation';

const snapshot: GitRemoteSnapshotDto = {
  repoPath: 'C:/repo',
  branch: 'main',
  upstream: null,
  defaultPushRemote: null,
  supportsPushUrlIsolation: true,
  remotes: [
    { name: 'primary', fetchUrls: ['https://one.test/repo.git'], pushUrls: ['https://one.test/repo.git'] },
    { name: 'backup', fetchUrls: ['https://two.test/repo.git'], pushUrls: ['https://two.test/repo.git'] },
  ],
};
const t = createLanguageTranslations('en').t;

it('explains an incomplete direct selection but permits asking before the transfer', () => {
  expect(remoteConfigurationIssue(snapshot, { selectionModes: { push: 'remember' }, pushRemotes: [] }, t)).toContain('at least one push target');
  expect(remoteConfigurationIssue(snapshot, { selectionModes: { fetch: 'remember' } }, t)).toContain('fetch source');
  expect(remoteConfigurationIssue(snapshot, { selectionModes: { push: 'ask' }, pushRemotes: [] }, t)).toBeNull();
});

it.each(['explicit', 'profile'])('retains a missing %s backup target for correction instead of reducing a push', (kind) => {
  const prefs: RemotePreferences =
    kind === 'explicit'
      ? { pushRemotes: ['primary', 'removed-backup'] }
      : { activeProfileId: 'both', profiles: [{ id: 'both', name: 'Both', remoteNames: ['primary', 'removed-backup'] }] };
  expect(remoteConfigurationPushTargets(snapshot, prefs)).toEqual(['primary', 'removed-backup']);
  expect(remoteConfigurationIssue(snapshot, prefs, t)).toContain('removed-backup');
});

it('explains a missing source even with only one remaining remote, and permits an explicit correction', () => {
  const single = { ...snapshot, remotes: [snapshot.remotes[0]] };
  expect(remoteConfigurationIssue(single, { pullRemote: 'removed' }, t)).toContain('removed');
  expect(remoteConfigurationIssue(single, { pullRemote: 'primary', selectionModes: { pull: 'remember' } }, t)).toBeNull();
  expect(remoteConfigurationPushTargets(single, { pushRemotes: [] })).toEqual(['primary']);
});
