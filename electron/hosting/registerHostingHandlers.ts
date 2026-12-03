import { handleNativeRequest } from '../main-process/handleNativeRequest';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { nativeMessage, nativeErrorMessage } from '../main-process/nativeMessage';
import { BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import type { GitService } from '../GitService';
import type { HostingOperation, HostingOperations } from '../../src/shared/ipc/contracts/hosting';
import { getLocalHostingWorkflows } from './HostingLocalWorkflows';
import { IpcChannel } from '../../src/types/ipcContract';
import type { HostedRepositoryRef, HostingChangeRequest } from '../../src/types/hostingDtos';
import type { BranchChangeTarget } from '../../src/shared/ipc/branchChange';
import type { SecretScanPushGuard } from '../main-process/ipc/git/secretScanPushGuard';
import { getAuthorizedSelectedFile, getAuthorizedProjectParentDirectory } from '../main-process/fileAccessGrant';
import { requireActiveRepositoryPath, repositoryPathKey } from '../main-process/activeRepositoryAuthorization';
import { RemotePreferencesStore } from '../git/RemotePreferencesStore';
import { remoteUrl } from '../git/remoteTransferValidation';
import { beginCommitProtection } from '../main-process/RepositoryCommitProtection';
import { repoJobRegistry } from '../main-process/repoJobRegistry';
import { emitJobEvent } from '../main-process/ipc/jobEvents';
import { errorFromGitFailure, gitFailureResult } from '../main-process/gitFailureResult';
import { hostingService, type HostingService } from './HostingService';
import { HostingReleaseSafety } from './HostingReleaseSafety';
import { getHostingReleaseContext } from './HostingReleaseContext';
import type { GitCredentialEnvironment } from './HostingCredentialBridge';
import { hasControlCharacters } from './hostingUrls';
import { parseReleaseCommits, RELEASE_COMMIT_FORMAT } from '../main-process/parsing';
import { RepositoryPublicationService } from './RepositoryPublicationService';
import { isAllowedAppNavigation, isDevelopmentRuntime } from '../main-process/security';

type Dependencies = { gitService: GitService; pushGuard?: SecretScanPushGuard; hostingService?: HostingService };
const MAX_TRANSFER_BYTES = 512 * 1024 * 1024;
const sameRepository = (left: HostedRepositoryRef, right: HostedRepositoryRef) =>
  left.connectionId === right.connectionId && left.repositoryId === right.repositoryId && left.fullPath === right.fullPath;

async function findChangeRequest(service: HostingService, repository: HostedRepositoryRef, id: string): Promise<HostingChangeRequest> {
  let cursor: string | undefined;
  for (let page = 0; page < 100; page++) {
    const response = await service.request('changeRequests', { repository, state: 'all', cursor });
    const result = response.items.find((request) => request.id === id);
    if (result) return result;
    if (!response.nextCursor) break;
    cursor = response.nextCursor;
  }
  throw new NativeMessageError('backend.hosting.changeRequestNoLongerAvailableRefreshItBefore');
}

async function checkoutChangeRequest<T extends boolean = false>(
  event: IpcMainInvokeEvent,
  input: HostingOperations['checkoutChangeRequest']['input'],
  gitService: GitService,
  service: HostingService,
  prepareOnly: T = false as T,
): Promise<T extends true ? BranchChangeTarget : true> {
  const repoPath = requireActiveRepositoryPath(input.repoPath, gitService.getRepoPath(), 'hosting:checkoutChangeRequest');
  service.validateRepository(input.repository);
  if (!/^(?:[a-f\d]{40}|[a-f\d]{64})$/i.test(input.expectedHeadSha)) throw new NativeMessageError('backend.hosting.verifiedChangeRequestHeadSHARequired');
  const generation = service.generation(input.repository.connectionId);
  const repoGeneration = repoJobRegistry.getGeneration();
  const current = () => {
    requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), 'hosting:checkoutChangeRequest');
    if (generation !== service.generation(input.repository.connectionId) || repoGeneration !== repoJobRegistry.getGeneration())
      throw new NativeMessageError('backend.hosting.repositoryAccountChangedRefreshChangeRequest');
  };
  const change = await findChangeRequest(service, input.repository, input.id);
  if (change.headSha !== input.expectedHeadSha || !sameRepository(change.target, input.repository))
    throw new NativeMessageError('backend.hosting.changeRequestHeadTargetChangedRefreshItBefore');
  const source = await service.request('repository', { repository: change.source });
  if (!sameRepository(source.ref, change.source) || !source.cloneUrl.startsWith('https://'))
    throw new NativeMessageError('backend.hosting.verifiedSourceRepositoryHTTPSCloneEndpointChanged');
  remoteUrl(source.cloneUrl);
  const protection = beginCommitProtection(repoPath);
  if (!protection) throw new NativeMessageError('backend.hostingReleaseSafety.anotherRepositoryWriteOperationRunning');
  const job = repoJobRegistry.begin(repoPath);
  const lifecycle = AbortSignal.any([job.signal, service.getConnectionSignal(input.repository.connectionId)]);
  let credential: GitCredentialEnvironment | undefined;
  try {
    if (source.cloneUrl.startsWith('https://'))
      credential = await service.createGitCredentialEnvironment({ connectionId: source.ref.connectionId, urls: [source.cloneUrl], signal: lifecycle });
    const signal = credential?.signal || lifecycle;
    const target = await gitService.runner.withExclusiveWrite(
      repoPath,
      'hosting-checkout-change-request',
      async (git) => {
        const run = async (args: string[]) => {
          current();
          return git.run(repoPath, args, { signal, envOverrides: credential?.envOverrides || { GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' } });
        };
        if (!prepareOnly && (await run(['status', '--porcelain'])).trim())
          throw new NativeMessageError('backend.hosting.commitStashLocalChangesBeforeCheckingOutChange');
        const adapter = await service.authenticatedAdapter(input.repository.connectionId);
        const names = (await run(['remote'])).trim().split(/\r?\n/).filter(Boolean);
        let matchingRemote = false;
        for (const name of names) {
          const urls = [
            ...new Set([
              ...(await run(['remote', 'get-url', '--all', name])).trim().split(/\r?\n/),
              ...(await run(['remote', 'get-url', '--push', '--all', name])).trim().split(/\r?\n/),
            ]),
          ].filter(Boolean);
          for (const url of urls) {
            const remote = await adapter.resolveRepository(url).catch(() => null);
            if (remote && (sameRepository(remote.ref, change.source) || sameRepository(remote.ref, change.target))) matchingRemote = true;
          }
        }
        if (!matchingRemote) throw new NativeMessageError('backend.hosting.activeLocalRepositoryDoesNotBelongChangeRequest');
        await run(['check-ref-format', `refs/heads/${change.sourceBranch}`]);
        const advertised = (await run(['ls-remote', '--', source.cloneUrl, `refs/heads/${change.sourceBranch}`])).trim().split(/\s+/)[0];
        if (advertised !== input.expectedHeadSha) throw new NativeMessageError('backend.hosting.remoteChangeRequestBranchChangedRefreshItBefore');
        await run(['fetch', '--no-tags', '--no-write-fetch-head', '--', source.cloneUrl, input.expectedHeadSha]);
        const fresh = await findChangeRequest(service, input.repository, input.id);
        if (
          fresh.headSha !== input.expectedHeadSha ||
          !sameRepository(fresh.source, change.source) ||
          !sameRepository(fresh.target, change.target) ||
          fresh.sourceBranch !== change.sourceBranch ||
          fresh.targetBranch !== change.targetBranch
        )
          throw new NativeMessageError('backend.hosting.changeRequestChangedDuringFetchRefreshItBefore');
        if (!prepareOnly && (await run(['status', '--porcelain'])).trim())
          throw new NativeMessageError('backend.hosting.localChangesAppearedDuringFetchCommitStashThem');
        const branch = `ogc/change-${change.number.replace(/[^a-z\d_-]/gi, '').slice(0, 40) || 'request'}-${input.expectedHeadSha.slice(0, 8)}`;
        const existing = (await run(['show-ref', '--verify', '--hash', `refs/heads/${branch}`]).catch(() => '')).trim();
        if (existing && existing !== input.expectedHeadSha) throw new NativeMessageError('backend.hosting.localChangeRequestBranchAlreadyPointsAnotherCommit');
        if (prepareOnly) return existing ? { kind: 'existing' as const, branch } : { kind: 'create' as const, branch, startPoint: input.expectedHeadSha };
        await run(existing ? ['checkout', '--no-guess', branch] : ['checkout', '--no-guess', '-b', branch, input.expectedHeadSha]);
        current();
      },
      signal,
    );
    return (prepareOnly ? target : true) as T extends true ? BranchChangeTarget : true;
  } finally {
    credential?.dispose();
    job.complete();
    protection();
  }
}

async function clone(event: IpcMainInvokeEvent, input: HostingOperations['clone']['input'], gitService: GitService, service: HostingService) {
  const parent = getAuthorizedProjectParentDirectory(event.sender.id, input.targetDir);
  if (!parent) throw new NativeMessageError('backend.hosting.chooseCloneDestinationUsingFolderPicker');
  const repository = await service.request('repository', { repository: input.repository });
  let url = input.useSsh ? repository.sshUrl : repository.cloneUrl;
  if (!url) throw new NativeMessageError('backend.hosting.providerDidNotReturnCloneURLTransport');
  if (url.startsWith('https://')) {
    const parsed = new URL(url);
    if (parsed.password || parsed.search || parsed.hash) throw new NativeMessageError('backend.hosting.providerReturnedInvalidHTTPSCloneURL');
    parsed.username = '';
    url = parsed.href;
  } else if (!url.startsWith('ssh://') && !/^(?:[^@\s/:]+@)?(?:\[[a-f\d:]+\]|[a-z\d.-]+):[^\s]+$/i.test(url))
    throw new NativeMessageError('backend.hosting.hostingClonesRequireHTTPSSSHTransport');
  remoteUrl(url);
  const controller = new AbortController();
  const lifecycle = AbortSignal.any([controller.signal, service.getConnectionSignal(input.repository.connectionId)]);
  const abort = () => controller.abort();
  event.sender.once('destroyed', abort);
  const generation = service.generation(input.repository.connectionId);
  const id = randomUUID();
  let credential;
  try {
    if (url.startsWith('https://'))
      credential = await service.createGitCredentialEnvironment({ connectionId: repository.ref.connectionId, urls: [url], signal: lifecycle });
    const result = await gitService.cloneRepo(
      url,
      parent,
      (message) => {
        if (service.generation(input.repository.connectionId) !== generation) controller.abort();
        if (!event.sender.isDestroyed()) emitJobEvent(event.sender, { id, operation: 'hosting:clone', status: 'progress', message, timestamp: Date.now() });
      },
      input.targetName || repository.name,
      { signal: credential?.signal || lifecycle, envOverrides: credential?.envOverrides },
    );
    if (!result.success) throw errorFromGitFailure({ error: result.error || nativeMessage('backend.clone.cloneFailed'), gitError: result.gitError });
    lifecycle.throwIfAborted();
    if (service.generation(input.repository.connectionId) !== generation)
      throw new NativeMessageError('backend.hosting.accountChangedDuringCloneBindRepositoryAccountAgain');
    const clonedPath = fs.realpathSync(result.repoPath);
    if (repositoryPathKey(path.dirname(clonedPath)) !== repositoryPathKey(parent))
      throw new NativeMessageError('backend.hosting.cloneResolvedOutsideSelectedParentDirectory');
    const actualRoot = (await gitService.runner.run(clonedPath, ['rev-parse', '--show-toplevel'], { signal: lifecycle })).trim();
    if (repositoryPathKey(actualRoot) !== repositoryPathKey(clonedPath)) throw new NativeMessageError('backend.hosting.clonedRepositoryRootCouldNotVerified');
    const origin = (await gitService.runner.run(clonedPath, ['remote', 'get-url', 'origin'], { signal: lifecycle })).trim();
    const resolved = await (await service.authenticatedAdapter(repository.ref.connectionId)).resolveRepository(origin);
    if (!resolved || !sameRepository(resolved.ref, repository.ref))
      throw new NativeMessageError('backend.hosting.cloneOriginChangedSelectHostingAccountExplicitly');
    lifecycle.throwIfAborted();
    const preferences = new RemotePreferencesStore();
    preferences.write(clonedPath, {
      ...preferences.read(clonedPath),
      hostingRemote: 'origin',
      hostingRepository: repository.ref,
      fetchRemote: 'origin',
      pushRemotes: ['origin'],
      bindings: [{ remoteName: 'origin', url: origin, repository: repository.ref }],
    });
    return { path: clonedPath };
  } finally {
    credential?.dispose();
    event.sender.removeListener('destroyed', abort);
  }
}

async function downloadArtifact(event: IpcMainInvokeEvent, input: HostingOperations['downloadArtifact']['input'], service: HostingService) {
  service.validateRepository(input.repository);
  const adapter = await service.authenticatedAdapter(input.repository.connectionId);
  const generation = service.generation(input.repository.connectionId);
  const window = BrowserWindow.fromWebContents(event.sender);
  const options = { title: nativeMessage('dialogs.downloadArtifact'), defaultPath: nativeMessage('dialogs.artifactArchiveName') };
  const selected = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options);
  if (selected.canceled || !selected.filePath) return null;
  const data = await adapter.downloadArtifact(input);
  if (generation !== service.generation(input.repository.connectionId)) throw new NativeMessageError('backend.hosting.hostingAccountChangedDuringDownload');
  if (data.length > MAX_TRANSFER_BYTES) throw new NativeMessageError('backend.hosting.artifactExceeds512MiBDownloadLimit');
  const destination = path.resolve(selected.filePath);
  const temporary = path.join(path.dirname(destination), `.${path.basename(destination)}.${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, destination);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
  return { path: destination };
}

async function releaseNotesCommits(input: HostingOperations['releaseNotesCommits']['input'], gitService: GitService) {
  const repoPath = requireActiveRepositoryPath(input.repoPath, gitService.getRepoPath(), 'hosting:releaseNotesCommits');
  const generation = repoJobRegistry.getGeneration();
  const resolve = async (ref: string) => {
    if (!ref || ref.length > 2000 || ref.startsWith('-') || hasControlCharacters(ref))
      throw new NativeMessageError('backend.hosting.validReleaseCommitReferenceRequired');
    return (await gitService.runCommandAtPath(repoPath, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`])).trim();
  };
  const target = await resolve(input.toRef);
  const previous = input.fromRef ? await resolve(input.fromRef) : null;
  const output = await gitService.runCommandAtPath(repoPath, [
    'log',
    '--max-count=401',
    RELEASE_COMMIT_FORMAT,
    previous ? `${previous}..${target}` : target,
    '--',
  ]);
  requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), 'hosting:releaseNotesCommits');
  if (generation !== repoJobRegistry.getGeneration()) throw new NativeMessageError('backend.hosting.repositoryChangedWhileLoadingReleaseCommits');
  return parseReleaseCommits(output).map(({ hash, subject, description, author, date }) => ({ sha: hash, message: subject, description, author, date }));
}

export function registerHostingHandlers({ gitService, pushGuard, hostingService: service = hostingService }: Dependencies): void {
  const releaseSafety = new HostingReleaseSafety({ gitService, hostingService: service, pushGuard });
  const publication = new RepositoryPublicationService({ gitService, hostingService: service });
  handleNativeRequest(IpcChannel.HostingRequest, async (event: IpcMainInvokeEvent, operation: HostingOperation, input: unknown) => {
    try {
      let data: unknown;
      if (['publicationContext', 'preparePublication', 'connectPublication', 'finishPublication', 'cancelPublication'].includes(operation)) {
        if (
          !event.senderFrame ||
          event.senderFrame !== event.sender.mainFrame ||
          !BrowserWindow.fromWebContents(event.sender) ||
          !isAllowedAppNavigation(event.senderFrame.url, { isDev: isDevelopmentRuntime(), mainProcessDir: path.join(__dirname, '..') })
        )
          throw new NativeMessageError('backend.hosting.repositoryPublicationRequiresTrustedAppWindow');
        if (operation === 'cancelPublication') data = publication.cancel((input as HostingOperations['cancelPublication']['input']).repoPath);
        else if (operation === 'publicationContext') data = await publication.context(input as HostingOperations['publicationContext']['input']);
        else if (operation === 'preparePublication') data = await publication.prepare(input as HostingOperations['preparePublication']['input']);
        else if (operation === 'connectPublication') data = await publication.connect(input as HostingOperations['connectPublication']['input']);
        else data = await publication.finish(input as HostingOperations['finishPublication']['input']);
      } else if (operation === 'inspectRelease') data = await releaseSafety.inspect(event, input as HostingOperations['inspectRelease']['input']);
      else if (operation === 'createRelease') data = await releaseSafety.create(event, input as HostingOperations['createRelease']['input']);
      else if (operation === 'syncReleaseTag') data = await releaseSafety.syncTag(event, input as HostingOperations['syncReleaseTag']['input']);
      else if (operation === 'downloadArtifact') data = await downloadArtifact(event, input as HostingOperations['downloadArtifact']['input'], service);
      else if (operation === 'clone') data = await clone(event, input as HostingOperations['clone']['input'], gitService, service);
      else if (operation === 'checkoutChangeRequest')
        data = await checkoutChangeRequest(event, input as HostingOperations['checkoutChangeRequest']['input'], gitService, service);
      else if (operation === 'prepareChangeRequestCheckout')
        data = await checkoutChangeRequest(event, input as HostingOperations['prepareChangeRequestCheckout']['input'], gitService, service, true);
      else if (operation === 'releaseNotesCommits') data = await releaseNotesCommits(input as HostingOperations['releaseNotesCommits']['input'], gitService);
      else if (operation === 'localWorkflows')
        data = await getLocalHostingWorkflows(input as HostingOperations['localWorkflows']['input'], gitService, service);
      else if (operation === 'releaseContext')
        data = await getHostingReleaseContext(input as HostingOperations['releaseContext']['input'], gitService, service);
      else if (operation === 'uploadAsset') {
        const params = input as HostingOperations['uploadAsset']['input'];
        releaseSafety.authorizeUpload(event.sender.id, params);
        const file = getAuthorizedSelectedFile(event.sender.id, params.filePath);
        if (!file) throw new NativeMessageError('backend.hosting.selectAssetThroughFilePickerBeforeUploading');
        if ((await fs.promises.stat(file)).size > MAX_TRANSFER_BYTES) throw new NativeMessageError('backend.hosting.assetExceeds512MiBUploadLimit');
        const bytes = await fs.promises.readFile(file);
        if (bytes.length > MAX_TRANSFER_BYTES) throw new NativeMessageError('backend.hosting.assetExceeds512MiBUploadLimit');
        releaseSafety.authorizeUpload(event.sender.id, params);
        data = await (await service.authenticatedAdapter(params.repository.connectionId)).uploadAsset({ ...params, filePath: file }, bytes);
      } else data = await service.request(operation, input as HostingOperations[typeof operation]['input']);
      return { success: true, data };
    } catch (error: unknown) {
      const status = typeof (error as { status?: unknown })?.status === 'number' ? (error as { status: number }).status : undefined;
      const code = (error as { code?: unknown })?.code;
      return {
        ...gitFailureResult(error, error instanceof Error ? nativeErrorMessage(error) : nativeMessage('output.hosting.hostingRequestFailed')),
        ...(status ? { status } : {}),
        ...(typeof code === 'string' && /^[a-z\d_-]{1,100}$/i.test(code) ? { code } : {}),
      };
    }
  });
}
