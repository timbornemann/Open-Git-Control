import { app } from 'electron';
import * as path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { HostingConnection, HostingOAuthConfig, HostingProvider } from '../../src/types/hostingDtos';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { writeTextFileAtomically } from '../main-process/atomicFile';
import { cacheFileIdentity } from '../main-process/cacheFileIdentity';
import { readUserDataObject } from '../main-process/userDataJson';
import { HOSTING_PROVIDERS, normalizeConnectionUrls } from './hostingUrls';

type RawDocument = Record<string, unknown> & { connections: unknown[] };
type ConnectionChange = { id: string; value: HostingConnection | null };
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const validOAuth = (value: unknown): value is HostingOAuthConfig =>
  record(value) &&
  typeof value.clientId === 'string' &&
  typeof value.redirectUri === 'string' &&
  (value.allowHttpLoopback === undefined || typeof value.allowHttpLoopback === 'boolean');

// Expose only understood account metadata to the renderer. The original JSON
// stays in the store, including fields introduced by another application version.
function publicConnection(raw: unknown): HostingConnection | null {
  if (!record(raw)) return null;
  const { id, label, baseUrl, apiBaseUrl, username, userId, oauth, serverVersion } = raw;
  const provider = raw.provider as HostingProvider;
  if (
    typeof id !== 'string' ||
    !id ||
    id.length > 200 ||
    typeof label !== 'string' ||
    !HOSTING_PROVIDERS.includes(provider) ||
    typeof baseUrl !== 'string' ||
    (apiBaseUrl !== undefined && typeof apiBaseUrl !== 'string') ||
    (username !== null && typeof username !== 'string') ||
    (userId !== null && typeof userId !== 'string') ||
    (oauth !== undefined && !validOAuth(oauth)) ||
    [raw.authenticated, raw.hasCredentials, raw.tokenPersisted].some((flag) => flag !== undefined && typeof flag !== 'boolean') ||
    (serverVersion !== undefined && typeof serverVersion !== 'string')
  )
    return null;
  try {
    const urls = normalizeConnectionUrls({ provider, label, baseUrl, apiBaseUrl });
    return {
      id,
      provider,
      label,
      ...urls,
      username,
      userId,
      authenticated: false,
      hasCredentials: false,
      ...(serverVersion !== undefined ? { serverVersion } : {}),
      ...(oauth ? { oauth: { clientId: oauth.clientId, redirectUri: oauth.redirectUri, allowHttpLoopback: oauth.allowHttpLoopback === true } } : {}),
    };
  } catch {
    return null;
  }
}

/** Versioned account metadata only; authentication material belongs in the encrypted store. */
export class HostingStore {
  // Compare just the affected record. Other accounts can change independently.
  private readonly observed = new Map<string, unknown>();
  constructor(private readonly filePath: () => string = () => path.join(app.getPath('userData'), 'hosting-connections.json')) {}

  private snapshot() {
    const file = this.filePath();
    const source = readUserDataObject(file);
    if (source.status === 'missing') return { file, identity: null, document: { version: 1, connections: [], legacyGithubMigrated: false } as RawDocument };
    if (
      source.status === 'unreadable' ||
      source.value.version !== 1 ||
      !Array.isArray(source.value.connections) ||
      (source.value.legacyGithubMigrated !== undefined && typeof source.value.legacyGithubMigrated !== 'boolean')
    ) {
      throw new NativeMessageError('backend.hostingStore.hostingConnectionsCouldNotReadExistingStorePreserved');
    }
    return { file, identity: source.identity, document: source.value as RawDocument };
  }

  read() {
    const { document } = this.snapshot();
    const connections = new Map<string, HostingConnection>();
    const unavailableIds = new Set<string>();
    this.observed.clear();
    for (const raw of document.connections) {
      if (!record(raw) || typeof raw.id !== 'string') continue;
      const connection = publicConnection(raw);
      if (!connection || connections.has(raw.id) || unavailableIds.has(raw.id)) {
        unavailableIds.add(raw.id);
        connections.delete(raw.id);
        this.observed.delete(raw.id);
        continue;
      }
      this.observed.set(connection.id, raw);
      connections.set(connection.id, connection);
    }
    return { connections: [...connections.values()], unavailableIds, legacyGithubMigrated: document.legacyGithubMigrated === true };
  }

  private indexForUpdate(document: RawDocument, id: string): number {
    const byId = (value: unknown) => record(value) && value.id === id;
    const index = document.connections.findIndex(byId);
    if ((index >= 0 && document.connections.slice(index + 1).some(byId)) || !isDeepStrictEqual(document.connections[index], this.observed.get(id))) {
      throw new NativeMessageError('backend.atomicFile.destinationChangedWhilePreparingReplacement');
    }
    return index;
  }

  assertCanUpdate(id: string): void {
    this.indexForUpdate(this.snapshot().document, id);
  }

  write(change: ConnectionChange | null, legacyGithubMigrated: boolean): void {
    const { file, identity, document } = this.snapshot();
    let updated: Record<string, unknown> | undefined;
    if (change) {
      const index = this.indexForUpdate(document, change.id);
      if (change.value === null) {
        if (index >= 0) document.connections.splice(index, 1);
      } else {
        if (change.value.id !== change.id || !publicConnection(change.value))
          throw new NativeMessageError('backend.hostingStore.invalidHostingConnectionStore');
        const previous = document.connections[index];
        updated = { ...(record(previous) ? previous : {}), ...change.value, authenticated: false, hasCredentials: false };
        if (change.value.oauth && record(previous) && record(previous.oauth)) updated.oauth = { ...previous.oauth, ...change.value.oauth };
        if (index < 0) document.connections.push(updated);
        else document.connections[index] = updated;
      }
    }
    if (legacyGithubMigrated) document.legacyGithubMigrated = true;
    writeTextFileAtomically(file, JSON.stringify(document, null, 2), path.dirname(file), () => cacheFileIdentity(file) === identity);
    // Keep exactly what JSON wrote, including the omission of undefined fields.
    if (change && updated) this.observed.set(change.id, JSON.parse(JSON.stringify(updated)));
    else if (change) this.observed.delete(change.id);
  }
}
