import { fieldArgument, nativeField, type NativeField } from '../nativeField';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { HostedRepositoryRef, RepositoryEndpoint } from '../../src/types/hostingDtos';
import { assertSafeGitRemoteTransport } from './GitRemoteTransportSafety';
import type {
  GitRemoteSnapshotDto,
  RemotePreferences,
  RemoteSelectionMode,
  RemoteSelectionSnapshot,
  RemoteTransferAction,
} from '../../src/types/remoteTransfers';

const hasControls = (value: string): boolean => [...value].some((character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);

export function remoteName(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > 128 ||
    hasControls(value) ||
    /[\s~^:?*\[\\]/.test(value) ||
    value.startsWith('-') ||
    value.startsWith('/') ||
    value.includes('..') ||
    value.endsWith('/')
  )
    throw new NativeMessageError('backend.remoteTransferValidation.invalidRemoteName');
  return value;
}

export function remoteUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 4_096 || hasControls(value) || value.startsWith('-'))
    throw new NativeMessageError('backend.remoteTransferValidation.invalidGitRemoteURL');
  const url = value.trim();
  if (url.startsWith('-')) throw new NativeMessageError('backend.remoteTransferValidation.invalidGitRemoteURL');
  assertSafeGitRemoteTransport(url);
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(url)?.[1]?.toLowerCase();
  if (scheme && !['https', 'http', 'ssh', 'git', 'file', 'ftp', 'ftps'].includes(scheme))
    throw new NativeMessageError('backend.gitRemoteTransportSafety.unsupportedGitRemoteTransport');
  if (scheme) {
    const parsed = new URL(url);
    if ((['http', 'https', 'ftp', 'ftps'].includes(scheme) && parsed.username) || parsed.password || parsed.search || parsed.hash)
      throw new NativeMessageError('backend.remoteTransferValidation.useCredentialFreeRemoteURLAndBindHosting');
  }
  return url;
}

export function refName(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 1_024 || hasControls(value) || /[\s~^:?*\[\\]/.test(value) || value.startsWith('-'))
    throw new NativeMessageError('backend.remoteTransferValidation.invalidBranchTagName');
  return value;
}

export function remoteFetchArguments(name: string, tagsOnly: boolean): string[] {
  if (typeof tagsOnly !== 'boolean') throw new NativeMessageError('backend.remoteTransferValidation.invalidFetchMode');
  return [
    'fetch',
    '--prune',
    '--no-tags',
    '--no-recurse-submodules',
    '--',
    name,
    ...(tagsOnly ? [`+refs/tags/*:refs/ogc/remote-tags/${remoteName(name)}/*`] : []),
  ];
}

export function remoteFetchConfiguration(name: string, options: { tagsOnly?: boolean; includeTags?: boolean }) {
  remoteName(name);
  if (options.includeTags && options.tagsOnly) throw new NativeMessageError('backend.remoteTransferValidation.tagOnlyAndCombinedFetchModesCannotUsed');
  const args = remoteFetchArguments(name, options.tagsOnly === true);
  if (options.includeTags) args.splice(1, 0, '--atomic', '--no-prune-tags');
  // Append a process-local mapping without replacing configured branch fetches,
  // custom destinations or negative refspecs. A tag-only command-line refspec
  // would suppress the configured branch fetch instead.
  const environment = options.includeTags ? gitConfigurationEnvironment([[`remote.${name}.fetch`, `+refs/tags/*:refs/ogc/remote-tags/${name}/*`]]) : {};
  return { args, environment };
}

function repositoryRef(value: unknown): HostedRepositoryRef | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object') throw new NativeMessageError('backend.remoteTransferValidation.invalidHostedRepositoryBinding');
  const candidate = value as HostedRepositoryRef;
  if (
    ![candidate.connectionId, candidate.repositoryId, candidate.fullPath].every(
      (field) => typeof field === 'string' && field.length > 0 && field.length <= 2_048 && !hasControls(field),
    )
  )
    throw new NativeMessageError('backend.remoteTransferValidation.invalidHostedRepositoryBinding');
  return { connectionId: candidate.connectionId, repositoryId: candidate.repositoryId, fullPath: candidate.fullPath };
}

function stringList(value: unknown, normalize: (value: unknown) => string, limit: number): string[] {
  if (!Array.isArray(value) || value.length > limit) throw new NativeMessageError('backend.remoteTransferValidation.invalidRemotePreferenceList');
  return [...new Set(value.map(normalize))];
}

function endpointBindings(value: unknown): RepositoryEndpoint[] {
  if (!Array.isArray(value) || value.length > 128) throw new NativeMessageError('backend.remoteTransferValidation.invalidEndpointBindings');
  const bindings = value.map((binding) => {
    if (!binding || typeof binding !== 'object') throw new NativeMessageError('backend.remoteTransferValidation.invalidEndpointBinding');
    if (binding.credentialMode !== undefined && !['hosting', 'system'].includes(binding.credentialMode))
      throw new NativeMessageError('backend.remoteTransferValidation.invalidEndpointCredentialMode');
    return {
      remoteName: remoteName(binding.remoteName),
      url: remoteUrl(binding.url),
      repository: repositoryRef(binding.repository) ?? null,
      ...(binding.credentialMode ? { credentialMode: binding.credentialMode as 'hosting' | 'system' } : {}),
    };
  });
  const keys = bindings.map((binding) => `${binding.remoteName}\0${binding.url}`);
  if (new Set(keys).size !== keys.length) throw new NativeMessageError('backend.remoteTransferValidation.endpointCanOnlyBoundOneHostingAccount');
  return bindings;
}

function objectEntries(value: unknown, limit: number, description: NativeField): [string, unknown][] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new NativeMessageError('backend.remoteTransferValidation.invalidDescription', { description: fieldArgument(description) });
  const entries = Object.entries(value);
  if (entries.length > limit) throw new NativeMessageError('backend.remoteTransferValidation.tooManyDescription', { description: fieldArgument(description) });
  return entries;
}

function selectionAction(value: string): RemoteTransferAction {
  if (!['fetch', 'pull', 'push'].includes(value)) throw new NativeMessageError('backend.remoteTransferValidation.invalidTransferSelectionAction');
  return value as RemoteTransferAction;
}

function normalizeSelectionModes(value: unknown): Partial<Record<RemoteTransferAction, RemoteSelectionMode>> {
  return Object.fromEntries(
    objectEntries(value, 3, nativeField('selectionModes')).map(([action, mode]) => {
      if (mode !== 'remember' && mode !== 'ask') throw new NativeMessageError('backend.remoteTransferValidation.invalidTransferSelectionMode');
      return [selectionAction(action), mode];
    }),
  );
}

function normalizeSelectionSnapshots(value: unknown): Partial<Record<RemoteTransferAction, RemoteSelectionSnapshot>> {
  return Object.fromEntries(
    objectEntries(value, 3, nativeField('selectionSnapshots')).map(([action, value]) => {
      selectionAction(action);
      const input = value as RemoteSelectionSnapshot;
      if (!input || typeof input !== 'object' || !Array.isArray(input.remotes) || !input.remotes.length || input.remotes.length > 32)
        throw new NativeMessageError('backend.remoteTransferValidation.invalidTransferSelectionSnapshot');
      if (action !== 'push' && input.remotes.length !== 1)
        throw new NativeMessageError('backend.remoteTransferValidation.sourceSelectionMustContainExactlyOneRemote');
      const remotes = input.remotes.map((remote) => {
        if (!remote || typeof remote !== 'object') throw new NativeMessageError('backend.remoteTransferValidation.invalidTransferSelectionRemote');
        const name = remoteName(remote.name);
        const urls = stringList(remote.urls, remoteUrl, 128);
        if (!urls.length) throw new NativeMessageError('backend.remoteTransferValidation.selectedRemoteNeedsURL');
        const bindings = endpointBindings(remote.bindings);
        if (bindings.some((binding) => binding.remoteName !== name || !urls.includes(binding.url)))
          throw new NativeMessageError('backend.remoteTransferValidation.selectionBindingDoesNotMatchEndpoint');
        return { name, urls, bindings };
      });
      if (new Set(remotes.map((remote) => remote.name)).size !== remotes.length)
        throw new NativeMessageError('backend.remoteTransferValidation.duplicateSelectedRemote');
      return [action, { remotes }];
    }),
  );
}

function normalizeBranchMappings(value: unknown): Record<string, string> {
  return Object.fromEntries(objectEntries(value, 256, nativeField('branchMappings')).map(([branch, destination]) => [refName(branch), refName(destination)]));
}

function normalizePushBranchMappings(value: unknown): Record<string, Record<string, string>> {
  return Object.fromEntries(
    objectEntries(value, 256, nativeField('pushBranchMappings')).map(([branch, targets]) => [
      refName(branch),
      Object.fromEntries(objectEntries(targets, 32, nativeField('pushTargetBranches')).map(([name, destination]) => [remoteName(name), refName(destination)])),
    ]),
  );
}

export function normalizeRemotePreferences(value: unknown): RemotePreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new NativeMessageError('backend.remoteTransferValidation.invalidRemotePreferences');
  const input = value as RemotePreferences;
  const result: RemotePreferences = {};
  if (input.hostingRemote !== undefined) result.hostingRemote = remoteName(input.hostingRemote);
  if (input.fetchRemote !== undefined) result.fetchRemote = remoteName(input.fetchRemote);
  if (input.pullRemote !== undefined) result.pullRemote = remoteName(input.pullRemote);
  if (input.pullStrategy !== undefined) {
    if (!['default', 'rebase', 'merge', 'ff-only'].includes(input.pullStrategy))
      throw new NativeMessageError('backend.remoteTransferValidation.invalidPullStrategy');
    result.pullStrategy = input.pullStrategy;
  }
  if (input.selectionModes !== undefined) result.selectionModes = normalizeSelectionModes(input.selectionModes);
  if (input.selectionSnapshots !== undefined) result.selectionSnapshots = normalizeSelectionSnapshots(input.selectionSnapshots);
  if (input.pullBranches !== undefined) result.pullBranches = normalizeBranchMappings(input.pullBranches);
  if (input.pushBranches !== undefined) result.pushBranches = normalizePushBranchMappings(input.pushBranches);
  if (input.hostingRepository !== undefined) result.hostingRepository = repositoryRef(input.hostingRepository);
  if (input.pushRemotes !== undefined) result.pushRemotes = stringList(input.pushRemotes, remoteName, 32);
  if (input.bindings !== undefined) result.bindings = endpointBindings(input.bindings);
  if (input.profiles !== undefined) {
    if (!Array.isArray(input.profiles) || input.profiles.length > 32) throw new NativeMessageError('backend.remoteTransferValidation.invalidPushProfiles');
    const ids = new Set<string>();
    result.profiles = input.profiles.map((profile) => {
      if (typeof profile.id !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(profile.id) || ids.has(profile.id))
        throw new NativeMessageError('backend.remoteTransferValidation.invalidPushProfileIdentifier');
      ids.add(profile.id);
      if (typeof profile.name !== 'string' || !profile.name.trim() || profile.name.length > 128)
        throw new NativeMessageError('backend.remoteTransferValidation.invalidPushProfileName');
      return {
        id: profile.id,
        name: profile.name.trim(),
        remoteNames: stringList(profile.remoteNames, remoteName, 32),
        ...(profile.destinationBranch ? { destinationBranch: refName(profile.destinationBranch) } : {}),
        ...(profile.targetBranches ? { targetBranches: normalizeTargetBranches(profile.targetBranches, profile.remoteNames) } : {}),
        ...(profile.tagNames ? { tagNames: stringList(profile.tagNames, refName, 64) } : {}),
      };
    });
  }
  if (input.activeProfileId !== undefined) {
    if (typeof input.activeProfileId !== 'string' || !result.profiles?.some((profile) => profile.id === input.activeProfileId))
      throw new NativeMessageError('backend.remoteTransferValidation.unknownActivePushProfile');
    result.activeProfileId = input.activeProfileId;
  }
  return result;
}

export function normalizeTargetBranches(value: unknown, names: string[]): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new NativeMessageError('backend.remoteTransferValidation.invalidTargetBranchMapping');
  const entries = Object.entries(value);
  if (entries.length > 32 || entries.some(([name]) => !names.includes(remoteName(name))))
    throw new NativeMessageError('backend.remoteTransferValidation.targetBranchMappingReferencesUnselectedRemote');
  return Object.fromEntries(entries.map(([name, branch]) => [name, refName(branch)]));
}

/** Stamps can intentionally reference obsolete endpoints; only active preferences need existing remotes. */
export function referencedRemotePreferenceNames(preferences: RemotePreferences): string[] {
  return [
    preferences.hostingRemote,
    preferences.fetchRemote,
    preferences.pullRemote,
    ...(preferences.pushRemotes ?? []),
    ...(preferences.profiles?.flatMap((profile) => profile.remoteNames) ?? []),
    ...(preferences.bindings?.map((binding) => binding.remoteName) ?? []),
    ...Object.values(preferences.pushBranches ?? {}).flatMap((mapping) => Object.keys(mapping)),
  ].filter((name): name is string => typeof name === 'string');
}

/** Explicit publication endpoints must be native URLs of the chosen named remotes. */
export function resolvePushTargetUrls(value: unknown, snapshot: GitRemoteSnapshotDto, names: string[]): Record<string, string[]> {
  const selections = value === undefined ? [] : objectEntries(value, 32, nativeField('pushTargetURLSelections'));
  const overrides = Object.fromEntries(
    selections.map(([name, urls]) => {
      if (!names.includes(remoteName(name))) throw new NativeMessageError('backend.remoteTransferValidation.pushURLSelectionReferencesUnselectedRemote');
      const selected = stringList(urls, remoteUrl, 128);
      if (!selected.length) throw new NativeMessageError('backend.remoteTransferValidation.pushURLSelectionCannotEmpty');
      return [name, selected];
    }),
  );
  return Object.fromEntries(
    [...new Set(names.map(remoteName))].map((name) => {
      const remote = snapshot.remotes.find((candidate) => candidate.name === name);
      if (!remote) throw new NativeMessageError('backend.createPushPlan.unknownPushRemote');
      const nativeUrls = [...new Set(remote.pushUrls.map(remoteUrl))];
      const urls = Object.hasOwn(overrides, name) ? overrides[name] : nativeUrls;
      if (!urls.length || urls.some((url) => !nativeUrls.includes(url)))
        throw new NativeMessageError('backend.remoteTransferValidation.selectedPushURLDoesNotBelongRemote');
      if (!snapshot.supportsPushUrlIsolation && remote.pushUrls.length > 1 && urls.length !== nativeUrls.length)
        throw new NativeMessageError('backend.remoteTransferValidation.targetedPushURLSelectionRequiresIsolatedPushURLs');
      return [name, urls];
    }),
  );
}

/** Git config runtime overlays are process-local and never stored in .git/config. */
export function gitConfigurationEnvironment(entries: [string, string][], base: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  const env = { ...base };
  let count = Number(env.GIT_CONFIG_COUNT ?? 0);
  if (!Number.isInteger(count) || count < 0 || count > 256) throw new NativeMessageError('backend.remoteTransferValidation.invalidGitRuntimeConfiguration');
  for (const [key, value] of entries) {
    env[`GIT_CONFIG_KEY_${count}`] = key;
    env[`GIT_CONFIG_VALUE_${count}`] = value;
    count += 1;
  }
  env.GIT_CONFIG_COUNT = String(count);
  return env;
}

export function isolatedPushEnvironment(name: string, url: string, isolate: boolean): NodeJS.ProcessEnv {
  const entries: [string, string][] = [
    ['push.followTags', 'false'],
    [`remote.${name}.mirror`, 'false'],
  ];
  if (isolate) entries.push([`remote.${name}.pushurl`, ''], [`remote.${name}.pushurl`, url]);
  return gitConfigurationEnvironment(entries);
}
