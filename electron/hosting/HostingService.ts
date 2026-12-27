import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { createHash, randomUUID } from 'crypto';
import type { HostingOperation, HostingOperations } from '../../src/shared/ipc/contracts/hosting';
import type { HostedRepositoryRef, HostingConnection, HostingConnectionInput } from '../../src/types/hostingDtos';
import { ADAPTER_OPERATIONS, type HostingAdapter, type HostingAdapterFactory } from './HostingAdapter';
import { createHostingAdapter } from './providers';
import { HostingStore } from './HostingStore';
import { HostingCredentialStore, type HostingCredential } from './HostingCredentialStore';
import { HostingCatalogStore } from './HostingCatalogStore';
import { HostingRepositoryCatalog } from './HostingRepositoryCatalog';
import { HostingAuth } from './HostingAuth';
import { HostingCredentialBridge, type GitCredentialRequest } from './HostingCredentialBridge';
import { normalizeConnectionUrls, hasControlCharacters } from './hostingUrls';
import { readSavedGithubTokenWithHost } from '../main-process/secureStore';
import { readGithubCatalogCache } from '../main-process/githubCatalogCache';
import { readSettingsWithMigration } from '../main-process/settingsStore';

export class HostingService {
  private loaded = false;
  private legacyGithubMigrated = false;
  private readonly connections = new Map<string, HostingConnection>();
  private readonly adapters = new Map<string, { generation: number; adapter: HostingAdapter }>();
  private readonly restorations = new Map<string, Promise<HostingConnection>>();
  private readonly catalog: HostingRepositoryCatalog;
  private readonly store: HostingStore;
  readonly credentialStore: HostingCredentialStore;
  readonly catalogStore: HostingCatalogStore;
  readonly auth: HostingAuth;
  private readonly credentialBridge: HostingCredentialBridge;

  constructor(
    private readonly factory: HostingAdapterFactory = createHostingAdapter,
    dependencies: { store?: HostingStore; credentials?: HostingCredentialStore; catalogs?: HostingCatalogStore; migrate?: boolean } = {},
  ) {
    this.store = dependencies.store || new HostingStore();
    this.credentialStore = dependencies.credentials || new HostingCredentialStore();
    this.catalogStore = dependencies.catalogs || new HostingCatalogStore();
    this.catalog = new HostingRepositoryCatalog(this.catalogStore, {
      connection: (id) => this.connection(id),
      generation: (id) => this.generation(id),
      authenticatedAdapter: (id) => this.authenticatedAdapter(id),
    });
    this.auth = new HostingAuth({
      credentials: this.credentialStore,
      updateWithCredential: (connection, credential) => this.updateWithCredential(connection, credential),
      getConnection: (id) => this.connection(id),
      updateConnection: (connection) => this.update(connection),
      factory,
    });
    this.credentialBridge = new HostingCredentialBridge((id, urls) => this.gitCredential(id, urls));
    if (dependencies.migrate === false) this.legacyGithubMigrated = true;
  }

  private load(): void {
    if (this.loaded) return;
    const stored = this.store.read();
    this.connections.clear();
    for (const connection of stored.connections)
      this.connections.set(connection.id, {
        ...connection,
        authenticated: false,
        hasCredentials: Boolean(this.credentialStore.get(connection.id)?.accessToken),
        tokenPersisted: this.credentialStore.isPersisted(connection.id),
      });
    this.legacyGithubMigrated ||= stored.legacyGithubMigrated;
    if (!this.legacyGithubMigrated) this.migrateGithub(stored.unavailableIds);
    this.loaded = true;
  }

  private migrateGithub(unavailableIds: ReadonlySet<string>): void {
    const settings = readSettingsWithMigration();
    const saved = readSavedGithubTokenWithHost();
    const host = saved ? saved.host || 'github.com' : settings.githubHost || 'github.com';
    // Unbound legacy credentials are never sent to an Enterprise server.
    const tokenHost = saved?.host || 'github.com';
    const id = `legacy-github-${createHash('sha256').update(host.toLowerCase()).digest('hex').slice(0, 16)}`;
    if (unavailableIds.has(id)) return;
    const configuredHost = settings.githubHost || 'github.com';
    if (configuredHost.toLowerCase() !== host.toLowerCase()) {
      const configuredId = `legacy-github-${createHash('sha256').update(configuredHost.toLowerCase()).digest('hex').slice(0, 16)}`;
      if (unavailableIds.has(configuredId)) return;
      if (!this.connections.has(configuredId)) {
        const urls = normalizeConnectionUrls({ provider: 'github', label: `GitHub (${configuredHost})`, baseUrl: `https://${configuredHost}` });
        this.update({
          id: configuredId,
          provider: 'github',
          label: `GitHub (${configuredHost})`,
          ...urls,
          username: null,
          userId: null,
          authenticated: false,
          hasCredentials: false,
        });
      }
    }
    const snapshot = readGithubCatalogCache(host);
    let connection = this.connections.get(id);
    if (!connection) {
      const urls = normalizeConnectionUrls({ provider: 'github', label: `GitHub (${host})`, baseUrl: `https://${host}` });
      connection = {
        id,
        provider: 'github',
        label: `GitHub (${host})`,
        ...urls,
        username: snapshot?.username || null,
        userId: null,
        authenticated: false,
        hasCredentials: false,
        ...(settings.githubOauthClientId && configuredHost.toLowerCase() === host.toLowerCase()
          ? { oauth: { clientId: settings.githubOauthClientId, redirectUri: 'http://127.0.0.1:49187/oauth/callback' } }
          : {}),
      };
      this.update(connection);
    }
    this.store.assertCanUpdate(id);
    let credentialsMigrated = !saved;
    if (saved && tokenHost === host && !this.credentialStore.get(id)?.accessToken)
      credentialsMigrated = this.credentialStore.set(id, { accessToken: saved.token, authType: 'token' });
    else if (saved && tokenHost === host) credentialsMigrated = this.credentialStore.isPersisted(id);
    connection = { ...connection, hasCredentials: Boolean(this.credentialStore.get(id)?.accessToken), tokenPersisted: this.credentialStore.isPersisted(id) };
    this.connections.set(id, connection);
    if (snapshot && !this.catalogStore.read(connection))
      void this.catalogStore
        .write(
          connection,
          snapshot.repos.map((repo) => ({
            ref: { connectionId: id, repositoryId: String(repo.id), fullPath: repo.fullName },
            name: repo.name,
            fullName: repo.fullName,
            private: repo.private,
            cloneUrl: repo.cloneUrl,
            htmlUrl: repo.htmlUrl,
            description: repo.description || null,
            defaultBranch: 'main',
            fork: false,
            updatedAt: repo.updatedAt,
          })),
        )
        .catch(() => undefined);
    if (credentialsMigrated) {
      this.store.write(null, true);
      this.legacyGithubMigrated = true;
    }
  }

  connection(id: string): HostingConnection {
    this.load();
    const connection = this.connections.get(id);
    if (!connection) throw new NativeMessageError('backend.hosting.hostingConnectionNotFound');
    return { ...connection };
  }

  listConnections(): HostingConnection[] {
    this.load();
    return [...this.connections.values()].map((connection) => ({
      ...connection,
      hasCredentials: Boolean(this.credentialStore.get(connection.id)?.accessToken),
      tokenPersisted: this.credentialStore.isPersisted(connection.id),
    }));
  }

  hasGithubInfrastructureConnection(): boolean {
    return this.listConnections().some(
      (connection) =>
        connection.provider === 'github' &&
        connection.baseUrl === 'https://github.com' &&
        connection.apiBaseUrl === 'https://api.github.com' &&
        connection.hasCredentials,
    );
  }

  async createGithubInfrastructureSession() {
    const connection = this.listConnections()
      .filter(
        (candidate) =>
          candidate.provider === 'github' &&
          candidate.baseUrl === 'https://github.com' &&
          candidate.apiBaseUrl === 'https://api.github.com' &&
          candidate.hasCredentials,
      )
      .sort((left, right) => Number(right.authenticated) - Number(left.authenticated))[0];
    if (!connection) return null;
    await this.authenticatedAdapter(connection.id);
    const generation = this.generation(connection.id);
    const credential = await this.auth.credentials(connection.id, generation);
    const { GitHubService } = await import('../GitHubService');
    const client = new GitHubService();
    const current = () => this.connections.has(connection.id) && generation === this.generation(connection.id);
    const abort = () => client.logout();
    const signal = this.auth.signal(connection.id);
    signal.addEventListener('abort', abort, { once: true });
    const dispose = () => {
      signal.removeEventListener('abort', abort);
      client.logout();
    };
    try {
      if (
        !(await client.authenticate(credential.accessToken, 'github.com', current)) ||
        !current() ||
        client.getUsername() !== this.connection(connection.id).username
      )
        throw new NativeMessageError('backend.hosting.githubComAccountChangedBeforeFeedbackSubmission');
      return { client, dispose };
    } catch (error) {
      dispose();
      throw error;
    }
  }

  private update(connection: HostingConnection): void {
    const previous = this.connections.get(connection.id);
    const migratedCatalog =
      previous && !previous.userId && connection.userId && previous.username === connection.username ? this.catalogStore.read(previous) : null;
    this.store.write({ id: connection.id, value: connection }, this.legacyGithubMigrated);
    this.connections.set(connection.id, { ...connection });
    if (migratedCatalog) void this.catalogStore.write(connection, migratedCatalog).catch(() => undefined);
  }

  private updateWithCredential(connection: HostingConnection, credential: HostingCredential): HostingConnection {
    const id = connection.id;
    this.store.assertCanUpdate(id);
    const previous = this.credentialStore.get(id);
    const persisted = this.credentialStore.set(id, credential);
    const updated = connection.authenticated ? { ...connection, tokenPersisted: persisted } : connection;
    try {
      this.update(updated);
    } catch (error) {
      if (previous) this.credentialStore.set(id, previous);
      else this.credentialStore.remove(id);
      throw error;
    }
    return updated;
  }

  saveConnection(input: HostingConnectionInput): HostingConnection {
    this.load();
    const urls = normalizeConnectionUrls(input);
    const existing = input.id ? this.connection(input.id) : undefined;
    const id = existing?.id || randomUUID();
    if (existing && (existing.provider !== input.provider || existing.baseUrl !== urls.baseUrl || existing.apiBaseUrl !== urls.apiBaseUrl))
      throw new NativeMessageError('backend.hosting.createNewConnectionUseDifferentProviderServer');
    if (!String(input.label || '').trim() || input.label.length > 200)
      throw new NativeMessageError('backend.hosting.connectionNameRequiredMaximum200Characters');
    if (
      input.oauth &&
      (typeof input.oauth.clientId !== 'string' ||
        !input.oauth.clientId ||
        input.oauth.clientId.length > 1000 ||
        typeof input.oauth.redirectUri !== 'string' ||
        input.oauth.redirectUri.length > 2000)
    )
      throw new NativeMessageError('backend.hosting.invalidOAuthApplicationConfiguration');
    const oauth = input.oauth
      ? { clientId: input.oauth.clientId, redirectUri: input.oauth.redirectUri, allowHttpLoopback: input.oauth.allowHttpLoopback === true }
      : undefined;
    const connection: HostingConnection = {
      ...existing,
      id,
      provider: input.provider,
      label: input.label.trim(),
      ...urls,
      username: existing?.username || null,
      userId: existing?.userId || null,
      authenticated: false,
      hasCredentials: Boolean(this.credentialStore.get(id)?.accessToken),
      oauth,
    };
    let updatedCredential: HostingCredential | undefined;
    if (input.clientSecret !== undefined) {
      const credential = this.credentialStore.get(id) || { accessToken: '' };
      if (input.clientSecret.trim()) updatedCredential = { ...credential, clientSecret: input.clientSecret.trim() };
      else if (credential.accessToken) updatedCredential = { ...credential, clientSecret: undefined };
    }
    if (updatedCredential) this.updateWithCredential(connection, updatedCredential);
    else this.update(connection);
    this.auth.cancel(id);
    return this.connection(id);
  }

  private preventLegacyCredentialReimport(id: string): void {
    if (!id.startsWith('legacy-github-') || this.legacyGithubMigrated) return;
    // An explicit logout/removal is durable user intent even when OS-backed
    // credential storage failed during import. Retain old recovery files, but
    // never adopt their token again after restarting the application.
    this.store.write(null, true);
    this.legacyGithubMigrated = true;
  }

  async removeConnection(id: string): Promise<void> {
    this.connection(id);
    this.store.assertCanUpdate(id);
    this.preventLegacyCredentialReimport(id);
    this.auth.cancel(id);
    const previous = this.credentialStore.get(id);
    this.credentialStore.remove(id);
    try {
      this.store.write({ id, value: null }, this.legacyGithubMigrated);
    } catch (error) {
      if (previous) this.credentialStore.set(id, previous);
      throw error;
    }
    this.connections.delete(id);
    this.adapters.delete(id);
    await this.catalogStore.remove(id);
  }

  generation(id: string): number {
    this.connection(id);
    return this.auth.generation(id);
  }

  getConnectionSignal(id: string): AbortSignal {
    this.connection(id);
    return this.auth.signal(id);
  }

  private adapter(id: string): HostingAdapter {
    const connection = this.connection(id);
    const generation = this.auth.generation(id);
    const cached = this.adapters.get(id);
    if (cached?.generation === generation) return cached.adapter;
    const adapter = this.factory(connection, () => this.auth.credentials(id, generation));
    this.adapters.set(id, { generation, adapter });
    return adapter;
  }

  async authenticatedAdapter(id: string): Promise<HostingAdapter> {
    if (!this.connection(id).authenticated) {
      let pending = this.restorations.get(id);
      if (!pending) {
        pending = this.auth.restore(id).finally(() => {
          if (this.restorations.get(id) === pending) this.restorations.delete(id);
        });
        this.restorations.set(id, pending);
      }
      await pending;
    }
    return this.adapter(id);
  }

  validateRepository(ref: HostedRepositoryRef): void {
    if (
      !ref ||
      typeof ref.connectionId !== 'string' ||
      typeof ref.repositoryId !== 'string' ||
      !ref.repositoryId ||
      ref.repositoryId.length > 1000 ||
      typeof ref.fullPath !== 'string' ||
      !ref.fullPath ||
      ref.fullPath.length > 2000 ||
      ref.fullPath.split('/').some((part) => !part || part === '.' || part === '..') ||
      hasControlCharacters(ref.fullPath) ||
      ref.fullPath.includes('\\')
    )
      throw new NativeMessageError('backend.hosting.invalidHostedRepositoryReference');
    this.connection(ref.connectionId);
  }

  private async gitCredential(id: string, urls: string[]) {
    const connection = this.connection(id);
    const base = new URL(connection.baseUrl);
    for (const value of urls) {
      const url = new URL(value);
      if (url.origin !== base.origin || !`${url.pathname}/`.startsWith(`${base.pathname.replace(/\/+$/, '')}/`))
        throw new NativeMessageError('backend.hosting.gitEndpointDoesNotBelongSelectedHostingConnection');
    }
    await this.authenticatedAdapter(id);
    const generation = this.auth.generation(id);
    const credential = await this.auth.credentials(id, generation);
    const username =
      connection.provider === 'bitbucket-cloud'
        ? credential.authType === 'oauth'
          ? 'x-token-auth'
          : 'x-bitbucket-api-token-auth'
        : connection.provider === 'gitlab' && credential.authType === 'oauth'
          ? 'oauth2'
          : credential.username || this.connection(id).username || 'git';
    return {
      username,
      password: credential.accessToken,
      isCurrent: () => this.auth.generation(id) === generation && this.connections.has(id) && this.connection(id).authenticated,
    };
  }

  createGitCredentialEnvironment(request: GitCredentialRequest) {
    const generation = this.generation(request.connectionId);
    if (request.expectedGeneration !== undefined && request.expectedGeneration !== generation)
      throw new NativeMessageError('backend.hosting.hostingSessionChangedAfterTransferReviewReviewPush');
    const signal = request.signal ? AbortSignal.any([request.signal, this.auth.signal(request.connectionId)]) : this.auth.signal(request.connectionId);
    return this.credentialBridge.createGitCredentialEnvironment({ ...request, signal });
  }

  async request<K extends HostingOperation>(operation: K, input: HostingOperations[K]['input']): Promise<HostingOperations[K]['output']> {
    const result = await this.execute(operation, input);
    return result as HostingOperations[K]['output'];
  }

  async branchCleanupMetadata(repository: HostedRepositoryRef, signal?: AbortSignal, includeMergedRequests?: boolean) {
    signal?.throwIfAborted();
    this.validateRepository(repository);
    const adapter = await this.authenticatedAdapter(repository.connectionId);
    signal?.throwIfAborted();
    return adapter.branchCleanupMetadata(repository, signal, includeMergedRequests);
  }

  private async execute(operation: HostingOperation, input: unknown): Promise<unknown> {
    const params = (input || {}) as Record<string, unknown>;
    const id = String(params.connectionId || (params.repository as HostedRepositoryRef | undefined)?.connectionId || '');
    if (operation === 'connections') return this.listConnections();
    if (operation === 'saveConnection') return this.saveConnection(input as HostingConnectionInput);
    if (operation === 'removeConnection') {
      await this.removeConnection(id);
      return true;
    }
    if (operation === 'login')
      return this.auth.login(id, String(params.token || ''), params.email as string | undefined, params.username as string | undefined);
    if (operation === 'loginBrowser') return this.auth.browser(id);
    if (operation === 'inspectCliLogin') return this.auth.inspectCli(id);
    if (operation === 'loginWithCli') return this.auth.cli(id, params.expectedUsername as string | undefined);
    if (operation === 'startDeviceLogin') return this.auth.startDevice(id);
    if (operation === 'pollDeviceLogin') return this.auth.pollDevice(id, String(params.deviceCode || ''));
    if (operation === 'cancelAuth') {
      this.connection(id);
      this.auth.cancel(id);
      return true;
    }
    if (operation === 'logout') {
      this.connection(id);
      this.store.assertCanUpdate(id);
      this.preventLegacyCredentialReimport(id);
      this.auth.logout(id);
      await this.catalogStore.remove(id);
      return true;
    }
    if (params.repository) this.validateRepository(params.repository as HostedRepositoryRef);
    if (params.source) {
      this.validateRepository(params.source as HostedRepositoryRef);
      if ((params.source as HostedRepositoryRef).connectionId !== id) throw new NativeMessageError('backend.hosting.crossProviderChangeRequestsNotSupported');
    }
    if (
      [
        'inspectRelease',
        'downloadArtifact',
        'uploadAsset',
        'createRelease',
        'syncReleaseTag',
        'clone',
        'checkoutChangeRequest',
        'prepareChangeRequestCheckout',
        'releaseNotesCommits',
        'releaseContext',
        'localWorkflows',
      ].includes(operation)
    )
      throw new NativeMessageError('backend.hosting.operationRequiresMainProcessRepositoryFileAuthorizationContext');
    if (operation === 'capabilities') {
      const adapter = this.connection(id).hasCredentials ? await this.authenticatedAdapter(id) : this.adapter(id);
      return adapter.capabilities(params.repository as HostedRepositoryRef | undefined, params.targetBranch as string | undefined);
    }
    if (operation === 'cachedRepositories') return this.catalog.cached(id);
    if (operation === 'repositories') return this.catalog.repositories(input as HostingOperations['repositories']['input']);
    if (operation === 'resolveRepository' && params.cachedOnly === true)
      return this.adapter(id).resolveCachedRepository(String(params.url || ''), (await this.catalog.cached(id)).items);
    const adapter = await this.authenticatedAdapter(id);
    if (operation === 'resolveRepository') return adapter.resolveRepository(String(params.url || ''));
    if (!ADAPTER_OPERATIONS.has(operation)) throw new NativeMessageError('backend.hosting.unknownHostingOperation');
    const method = adapter[operation as keyof HostingAdapter];
    if (typeof method !== 'function') throw new NativeMessageError('backend.hosting.unknownHostingOperation');
    return (method as (request: unknown) => Promise<unknown>).call(adapter, input);
  }
}

export const hostingService = new HostingService();
