import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import type { BranchCleanupCandidate, BranchCleanupHostingMetadata, BranchCleanupOutcome } from '../../src/shared/ipc/branchCleanup';
import type { RemotePreferences } from '../../src/types/remoteTransfers';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { GitRunner } from './GitRunner';
import type { RemoteTransferService } from './RemoteTransferService';
import type { CredentialEnvironmentFactory } from './remoteTransferModels';
import { gitConfigurationEnvironment, remoteUrl } from './remoteTransferValidation';
import { redactGitSensitiveText } from './GitErrorFormatter';
import { CLEANUP_OID, cleanupDigest, cleanupError, type CleanupContext, type CleanupEndpoint, type CleanupRemoteState } from './branchCleanupModel';

type Dependencies = {
  git: GitRunner;
  transfers: RemoteTransferService;
  credentials?: CredentialEnvironmentFactory;
  credentialGeneration?: (id: string) => number;
  accountVersion: () => string;
  metadata: (endpoint: CleanupEndpoint, signal: AbortSignal, includeMergedRequests: boolean) => Promise<BranchCleanupHostingMetadata | null>;
};

function transportUrl(repo: string, url: string) {
  const windowsPath = /^[a-z]:[/\\]/i.test(url);
  const transport = /^[a-z][a-z\d+.-]*:\/\//i.test(url) || (!windowsPath && /^(?:[^@/]+@)?[^/\\:]+:/.test(url));
  return transport ? url : pathToFileURL(path.resolve(repo, url)).href;
}

type ReviewedBranch = Pick<BranchCleanupCandidate, 'name' | 'oid'>;
type Deletion = Pick<BranchCleanupOutcome, 'status' | 'message'>;

function deletionArgs({ name, oid }: ReviewedBranch) {
  const ref = `refs/heads/${name}`;
  return { lease: `--force-with-lease=${ref}:${oid}`, refspec: `:${ref}` };
}

/** Each push uses one reviewed endpoint and fits within the Windows command line limit. */
export function serverCleanupBatches(candidates: BranchCleanupCandidate[]) {
  const batches: BranchCleanupCandidate[][] = [];
  const pending = new Map<string, { branches: BranchCleanupCandidate[]; size: number }>();
  for (const candidate of candidates) {
    const { lease, refspec } = deletionArgs(candidate);
    const size = Buffer.byteLength(lease) + Buffer.byteLength(refspec) + 6;
    let batch = pending.get(candidate.comparisonId);
    // Leave room for the executable, URL, fixed flags and quoting.
    if (!batch || batch.branches.length >= 100 || batch.size + size > 24_000) {
      batch = { branches: [], size: 0 };
      batches.push(batch.branches);
      pending.set(candidate.comparisonId, batch);
    }
    batch.size += size;
    batch.branches.push(candidate);
  }
  return batches;
}

export function parseCleanupAdvertisement(output: string) {
  const heads = new Map<string, string>();
  let defaultBranch = '';
  for (const line of output.split(/\r?\n/).filter(Boolean)) {
    const fields = line.split('\t');
    if (fields.length !== 2) throw new NativeMessageError('backend.branchCleanupRemotes.incompleteRemoteBranchInventory');
    const [oid, ref] = fields;
    if (oid.startsWith('ref: ')) {
      if (ref !== 'HEAD' || !oid.startsWith('ref: refs/heads/')) throw new NativeMessageError('backend.branchCleanupRemotes.invalidRemoteDefaultBranch');
      defaultBranch = oid.slice('ref: refs/heads/'.length);
    } else {
      if (!CLEANUP_OID.test(oid)) throw new NativeMessageError('backend.branchCleanupRemotes.invalidRemoteBranchRevision');
      if (ref === 'HEAD') continue;
      if (!ref.startsWith('refs/heads/') || heads.has(ref.slice(11)))
        throw new NativeMessageError('backend.branchCleanupRemotes.incompleteRemoteBranchInventory');
      heads.set(ref.slice(11), oid);
    }
  }
  return { heads, defaultBranch };
}

export class BranchCleanupRemotes {
  constructor(private readonly deps: Dependencies) {}

  async configuration(repo: string) {
    const [snapshot, config] = await Promise.all([this.deps.transfers.getRemotes(repo), this.deps.git.run(repo, ['config', '--null', '--list'])]);
    const preferences = this.deps.transfers.getPreferences(repo);
    const endpoints: CleanupEndpoint[] = [];
    for (const remote of snapshot.remotes) {
      for (const url of new Set([...remote.fetchUrls, ...remote.pushUrls])) {
        remoteUrl(url);
        const binding = preferences.bindings?.find((entry) => entry.remoteName === remote.name && entry.url === url);
        const connectionId = binding?.credentialMode === 'system' ? null : (binding?.repository?.connectionId ?? null);
        endpoints.push({
          id: cleanupDigest([remote.name, url]).slice(0, 32),
          remoteName: remote.name,
          url,
          canDelete: remote.pushUrls.includes(url),
          canIsolate: true,
          fetchUrl: remote.fetchUrls[0] === url,
          connectionId,
          credentialGeneration: connectionId ? (this.deps.credentialGeneration?.(connectionId) ?? 0) : null,
          ...(binding?.repository ? { repository: binding.repository } : {}),
        });
      }
    }
    if (endpoints.length > 64) throw new NativeMessageError('backend.branchCleanupRemotes.tooManyRemoteEndpointsCompleteCleanupInspection');
    return { endpoints, preferences, fingerprint: this.fingerprint(repo, config, preferences) };
  }

  fingerprint(repo: string, config: string, preferences = this.deps.transfers.getPreferences(repo)) {
    return cleanupDigest([config, preferences, this.deps.accountVersion()]);
  }

  private async scope<T>(
    endpoint: CleanupEndpoint,
    context: CleanupContext,
    environment: NodeJS.ProcessEnv,
    work: (env: NodeJS.ProcessEnv, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    context.ensureActive();
    const signal = AbortSignal.any([context.signal, AbortSignal.timeout(45_000)]);
    const base = { ...environment, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
    const scope = await this.deps.credentials?.({
      connectionId: endpoint.connectionId,
      urls: [endpoint.url],
      signal,
      envOverrides: base,
      expectedGeneration: endpoint.credentialGeneration ?? undefined,
    });
    try {
      const scopedSignal = scope?.signal ? AbortSignal.any([signal, scope.signal]) : signal;
      return await work(scope?.envOverrides ?? base, scopedSignal);
    } finally {
      await scope?.dispose();
    }
  }

  async read(repo: string, endpoint: CleanupEndpoint, context: CleanupContext, fetchObjects = true): Promise<CleanupRemoteState> {
    const state: CleanupRemoteState = { endpoint, heads: new Map(), defaultBranch: '', complete: false, metadata: null };
    try {
      await this.scope(endpoint, context, {}, async (envOverrides, signal) => {
        const advertise = async () =>
          parseCleanupAdvertisement(
            await this.deps.git.run(repo, ['ls-remote', '--symref', '--', transportUrl(repo, endpoint.url), 'HEAD', 'refs/heads/*'], { envOverrides, signal }),
          );
        const advertised = await advertise();
        state.heads = advertised.heads;
        state.defaultBranch = advertised.defaultBranch;
        if (fetchObjects && state.heads.size) {
          const entries = [...state.heads];
          const objects = await this.deps.git.runWithInput(
            repo,
            ['cat-file', '--batch-check=%(objectname) %(objecttype)'],
            `${entries.map(([, oid]) => oid).join('\n')}\n`,
            { envOverrides, signal },
          );
          const present = new Set(
            objects
              .split(/\r?\n/)
              .filter((line) => line.endsWith(' commit'))
              .map((line) => line.split(' ')[0]),
          );
          const missing = entries.filter(([, oid]) => !present.has(oid));
          for (let offset = 0; offset < missing.length; offset += 64) {
            context.ensureActive();
            // Explicit source-only refspecs and an empty refmap download objects without updating local refs or FETCH_HEAD.
            await this.deps.git.run(
              repo,
              [
                'fetch',
                '--atomic',
                '--no-prune',
                '--no-prune-tags',
                '--no-tags',
                '--no-recurse-submodules',
                '--no-write-fetch-head',
                '--refmap=',
                '--',
                transportUrl(repo, endpoint.url),
                ...missing.slice(offset, offset + 64).map(([name]) => `refs/heads/${name}`),
              ],
              { envOverrides, signal },
            );
          }
          const checked = await advertise();
          if (cleanupDigest([...checked.heads].sort()) !== cleanupDigest([...state.heads].sort()) || checked.defaultBranch !== state.defaultBranch)
            throw new NativeMessageError('backend.branchCleanupRemotes.remoteBranchesChangedWhileDownloadingInspectAgain');
        }
        context.ensureActive();
        state.complete = true;
      });
      try {
        // Only the initial analysis uses historical merge proofs. Always recheck open requests and protection.
        state.metadata = await this.deps.metadata(endpoint, context.signal, fetchObjects);
        if (state.metadata?.defaultBranch && state.defaultBranch && state.metadata.defaultBranch !== state.defaultBranch) {
          state.metadata = {
            ...state.metadata,
            complete: false,
            problem: nativeMessage('output.branchCleanupRemotes.serverDefaultBranchChangedDuringInspectionInspectAgain'),
          };
        }
        if (!state.defaultBranch) state.defaultBranch = state.metadata?.defaultBranch ?? '';
        if (!state.metadata?.complete)
          state.problem = state.metadata?.problem || nativeMessage('output.branchCleanupRemotes.serverProtectionAndOpenChangeRequestsCouldNot');
      } catch (error) {
        context.ensureActive();
        state.problem = cleanupError(error);
      }
    } catch (error) {
      context.ensureActive();
      state.problem = cleanupError(error);
    }
    return state;
  }

  async readAll(repo: string, endpoints: CleanupEndpoint[], context: CleanupContext) {
    const result: CleanupRemoteState[] = [];
    for (const endpoint of endpoints) {
      context.ensureActive();
      context.progress(`remotes: ${endpoint.remoteName} (${endpoint.url})`);
      result.push(await this.read(repo, endpoint, context));
    }
    return result;
  }

  async delete(repo: string, endpoint: CleanupEndpoint, branches: ReviewedBranch[], context: CleanupContext): Promise<Deletion[]> {
    if (!branches.length) return [];
    const args = branches.map(deletionArgs);
    let message = '';
    let attempted = false;
    const rejected = new Map<string, string>();
    try {
      await this.scope(endpoint, context, gitConfigurationEnvironment([['push.followTags', 'false']]), async (envOverrides, signal) => {
        context.ensureActive();
        attempted = true;
        // A named remote also updates its fetch-tracking refs, even when its push URL is a different server. Use the reviewed URL directly.
        const result = await this.deps.git.runResult(
          repo,
          [
            'push',
            '--porcelain',
            '--no-follow-tags',
            '--recurse-submodules=no',
            ...args.map(({ lease }) => lease),
            '--',
            transportUrl(repo, endpoint.url),
            ...args.map(({ refspec }) => refspec),
          ],
          { envOverrides, signal },
        );
        message = redactGitSensitiveText(result.stderr.trim());
        for (const line of result.stdout.split(/\r?\n/)) {
          const [flag, mapping, detail] = line.split('\t');
          // Git can include a source label even on a deletion. Match only the destination.
          const destination = mapping?.split(':')[1];
          if (flag === '!' && destination?.startsWith('refs/heads/'))
            rejected.set(destination.slice('refs/heads/'.length), redactGitSensitiveText(detail ?? ''));
        }
      });
    } catch (error) {
      message = redactGitSensitiveText(cleanupError(error));
    }
    if (!attempted)
      return branches.map(() => ({ status: context.signal.aborted ? 'skipped' : 'failed', message: context.signal.aborted ? 'cancelled' : message }));
    // A cancelled or disconnected push can already have been accepted. Verify its outcome without issuing another write.
    const verification: CleanupContext = { ...context, signal: AbortSignal.timeout(20_000), ensureActive: () => {} };
    try {
      const actual = await this.scope(endpoint, verification, {}, async (envOverrides, signal) =>
        parseCleanupAdvertisement(
          await this.deps.git.run(repo, ['ls-remote', '--refs', '--', transportUrl(repo, endpoint.url), ...branches.map(({ name }) => `refs/heads/${name}`)], {
            envOverrides,
            signal,
          }),
        ),
      );
      return branches.map(({ name, oid }): Deletion => {
        const tip = actual.heads.get(name);
        if (rejected.has(name) && tip !== oid) return { status: 'skipped', message: 'changed' };
        if (!tip) return { status: 'deleted', message: 'deleted' };
        // An accepted deletion followed by recreation cannot be attributed from the new tip alone.
        if (tip !== oid) return { status: 'unknown', message: 'changed' };
        return { status: 'failed', message: rejected.get(name) || message || nativeMessage('backend.branchCleanupRemotes.serverRejectedDeletion') };
      });
    } catch (error) {
      const problem = redactGitSensitiveText(cleanupError(error));
      return branches.map(({ name }) => ({ status: 'unknown', message: `${rejected.get(name) || message}\n${problem}`.trim() }));
    }
  }

  preferences(repo: string): RemotePreferences {
    return this.deps.transfers.getPreferences(repo);
  }
}
