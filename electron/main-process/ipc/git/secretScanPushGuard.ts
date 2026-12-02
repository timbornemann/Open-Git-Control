import { normalizePushArgs, preflightSources, pushArgsKey } from './pushScanArgs';
import { handleNativeRequest } from '../../handleNativeRequest';
import { NativeMessageError } from '../../../../src/shared/nativeTranslation';
import { nativeMessage, nativeErrorMessage } from '../../nativeMessage';
import { repositorySecretScanAllowlistService, type RepositorySecretScanAllowlistReader } from '../../repositorySecretScanAllowlist';
import { createHash } from 'crypto';
import type { GitService } from '../../../GitService';
import type { SecretScanService, SecretScanResult } from '../../../SecretScanService';
import { redactGitSensitiveText } from '../../../git/GitErrorFormatter';
import type { AppSettings } from '../../../settings';
import { IpcChannel } from '../../../../src/types/ipcContract';
import { createJobId } from '../../gitCommandPolicy';
import type { RepoJobRegistry } from '../../repoJobRegistry';
import { repositoryPathKey, requireActiveRepositoryPath } from '../../activeRepositoryAuthorization';
import { emitJobEvent } from '../jobEvents';
import type { RemoteTransferContext } from '../../../git/remoteTransferModels';
import type { PushSecretScanScope } from '../../../git/PushSecretScanScope';
import { PushSecretScanPreflight } from '../../PushSecretScanPreflight';
import { gitConfigurationEntries } from '../../../git/GitConfigurationEntries';

type PushScanResolver = (repoPath: string, args: string[], context: RemoteTransferContext) => Promise<PushSecretScanScope | null>;

type SecretScanPushGuardDeps = {
  gitService: GitService;
  secretScanService: SecretScanService;
  allowlistReader?: RepositorySecretScanAllowlistReader;
  readSettingsWithMigration: () => AppSettings;
  repoJobRegistry: RepoJobRegistry;
};

type SecretScanPushApproval = {
  repoKey: string;
  argsKey: string;
  stateFingerprint: string;
  strictness: AppSettings['secretScanStrictness'];
  senderId: number | null;
  expiresAt: number;
  verifyRemote?: (checkRemote?: boolean) => Promise<void>;
  immutablePlan?: boolean;
};

type CompletedRendererScan = SecretScanPushApproval & { hasFindings: boolean };

export type SecretScanPushGuard = {
  /**
   * For a `push`, returns `null` to allow the push, or an error result to block
   * it. Runs (or bypasses via a bound approval) the secret scan first.
   */
  requirePushSecretScanApproval: (event: any, rawArgs: unknown[], expectedRepoPath: string) => Promise<{ success: false; error: string } | null>;
  /** Aborts any in-flight scan, e.g. when the active repository changes. */
  abortActiveScan: () => void;
  setActiveRepository?: (repoPath: string) => void;
  /** Registers a Main-owned plan resolver; no remote exclusions cross IPC. */
  setPushScanResolver?: (resolve: PushScanResolver) => void;
  configurePreflight?: (preparation: Parameters<PushSecretScanPreflight['configure']>[0]) => void;
  /** Keeps every endpoint in a batch bound to the policy checked before authorization. */
  createPushPolicyVerifier?: (repoPath: string) => Promise<() => void>;
};

const senderIdOf = (event: any): number | null => {
  const id = event?.sender?.id;
  return typeof id === 'number' ? id : null;
};

const outgoingScanCommits = (scope: PushSecretScanScope | null) => (scope ? [...scope.historyCommits, ...scope.tagCommits] : undefined);
const PUSH_STATE_CHANGED_ERROR = 'secretScan.pushChanged';
const PUSH_STATE_VERIFICATION_ERROR = 'secretScan.pushUnverified';

const completedScanProgress = (result: SecretScanResult) => ({
  phase: 'complete' as const,
  checkedLines: result.stats.checkedLines,
  ...(result.pushScope ? { pushScope: result.pushScope } : {}),
});

const relevantPushConfig = (rawConfig: string): string => {
  return JSON.stringify(gitConfigurationEntries(rawConfig).filter(([key]) => /^(?:push|remote|branch|url|credential)\./i.test(key)));
};

async function immutablePushHead(gitService: GitService, repoPath: string) {
  const result = await gitService.runner.runResult(repoPath, ['rev-parse', '--verify', 'HEAD']);
  if (result.exitCode === 0) return result.stdout.trim();
  if ([1, 128].includes(result.exitCode)) return 'unresolved-head'; // Explicit source branches can be pushed from an unborn HEAD.
  throw new NativeMessageError(PUSH_STATE_VERIFICATION_ERROR);
}

/**
 * Captures everything that can change which objects and destinations a push
 * publishes. Only the SHA-256 digest is retained; remote URLs or other
 * potentially sensitive configuration values never leave this function.
 */
const readPushStateFingerprint = async (
  gitService: GitService,
  repoPath: string,
  allowlistReader: RepositorySecretScanAllowlistReader,
  immutablePlan = false,
): Promise<string> => {
  try {
    // Main-owned plans already validate exact source OIDs, destinations, config,
    // credentials and ownership. The mutable index is not published by them.
    if (immutablePlan)
      return createHash('sha256')
        .update(JSON.stringify([await immutablePushHead(gitService, repoPath), allowlistReader.read(repoPath).version]))
        .digest('hex');
    const head = await gitService.runCommandAtPath(repoPath, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=no']);
    const index = await gitService.runCommandAtPath(repoPath, ['ls-files', '--stage', '-v', '--full-name', '-z']);
    const refs = await gitService.runCommandAtPath(repoPath, ['for-each-ref', '--format=%(refname)%00%(objectname)%00%(symref)%00']);
    const config = relevantPushConfig(await gitService.runCommandAtPath(repoPath, ['config', '--null', '--list']));

    const hash = createHash('sha256');
    for (const [label, value] of [
      ['head', head],
      ['index', index],
      ['refs', refs],
      ['config', config],
      ['allowlist', allowlistReader.read(repoPath).version],
    ] as const) {
      hash.update(label, 'utf8');
      hash.update('\0', 'utf8');
      hash.update(value, 'utf8');
      hash.update('\0', 'utf8');
    }
    return hash.digest('hex');
  } catch {
    // Git/config diagnostics can contain credentials. Never echo them here.
    throw new NativeMessageError(PUSH_STATE_VERIFICATION_ERROR);
  }
};

export function registerSecretScanPushGuard({
  gitService,
  secretScanService,
  allowlistReader = repositorySecretScanAllowlistService,
  readSettingsWithMigration,
  repoJobRegistry,
}: SecretScanPushGuardDeps): SecretScanPushGuard {
  let activeSecretScanController: AbortController | null = null;
  let resolvePushScan: PushScanResolver | undefined;
  /**
   * One-shot bypass after the in-app secret-scan dialog confirmed "push anyway".
   * The approval is bound to the exact push it was granted for (sender window,
   * active repository, arguments, HEAD, index, refs and push configuration) and
   * expires quickly, so an approval for one push cannot silently authorize a
   * different push or a push in another repository.
   */
  let secretScanPushApproval: SecretScanPushApproval | null = null;
  let completedRendererScan: CompletedRendererScan | null = null;
  const preflight = new PushSecretScanPreflight({ gitService, secretScanService, readSettings: readSettingsWithMigration, allowlistReader });

  const activeRepoKey = (): string => {
    const activeRepoPath = gitService.getRepoPath();
    return activeRepoPath ? repositoryPathKey(activeRepoPath) : '';
  };

  const preparePushScope = async (event: any, pushArgs: unknown, repoJob: ReturnType<RepoJobRegistry['begin']>, controller: AbortController) => {
    const ensureActive = () => {
      repoJob.ensureActive();
      controller.signal.throwIfAborted();
      if (repoJobRegistry.getGeneration() !== repoJob.generation) throw new NativeMessageError(PUSH_STATE_CHANGED_ERROR);
      requireActiveRepositoryPath(repoJob.repoPath, gitService.getRepoPath(), IpcChannel.GitScanPushSecrets);
    };
    const scope =
      Array.isArray(pushArgs) && resolvePushScan
        ? await resolvePushScan(repoJob.repoPath, normalizePushArgs(pushArgs), {
            ownerId: senderIdOf(event) ?? 0,
            generation: repoJob.generation,
            signal: controller.signal,
            ensureActive,
          })
        : null;
    ensureActive();
    return {
      pushScanScope: scope,
      ensureActive,
      options: {
        pushScanScope: scope ?? undefined,
        ...(scope ? { envOverrides: { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' } } : {}),
      },
    };
  };

  const scanPushSecrets = async (
    event: any,
    params: {
      includeTags?: unknown;
      repoPath?: unknown;
      revisions?: unknown;
      excludeRemote?: unknown;
      pushArgs?: unknown;
      progressId?: unknown;
      recordRendererScan?: boolean;
    } = {},
  ) => {
    activeSecretScanController?.abort();
    if (params.recordRendererScan) {
      completedRendererScan = null;
      secretScanPushApproval = null;
    }
    let repoPath: string;
    try {
      repoPath = requireActiveRepositoryPath(params.repoPath, gitService.getRepoPath(), IpcChannel.GitScanPushSecrets);
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.git.repositoryPathRequired') };
    }
    const repoJob = repoJobRegistry.begin(repoPath);
    let resumePreflight = () => {};
    const controller = new AbortController();
    repoJob.signal.addEventListener('abort', () => controller.abort(), { once: true });
    activeSecretScanController = controller;
    const jobId = createJobId('security-secret-scan');
    const operation = 'security:secret-scan';
    const progressId = typeof params.progressId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(params.progressId) ? params.progressId : undefined;
    const progressContext = { repoPath: repoJob.repoPath, progressId };
    emitJobEvent(event.sender, {
      id: jobId,
      operation,
      status: 'start',
      message: nativeMessage('backend.secretScanCommitGuard.secretScanStarted'),
      details: { ...progressContext, secretScan: { phase: 'preparing', checkedLines: 0 } },
      timestamp: Date.now(),
    });

    try {
      const sources = preflightSources(params.pushArgs);
      const settings = readSettingsWithMigration();
      const scanStrictness = settings.secretScanStrictness;
      const allowlist = await allowlistReader.prepare(repoJob.repoPath);
      const bindsPushState = Array.isArray(params.pushArgs);
      const { pushScanScope, ensureActive, options: scopeOptions } = await preparePushScope(event, params.pushArgs, repoJob, controller);
      const outgoing = outgoingScanCommits(pushScanScope);
      resumePreflight = await preflight.handoff(sources, controller.signal, outgoing);
      const immutablePlan = Boolean(pushScanScope);
      const stateFingerprintBefore = bindsPushState ? await readPushStateFingerprint(gitService, repoJob.repoPath, allowlistReader, immutablePlan) : null;
      const result = await secretScanService.scanPushDiffs({
        repoPath: repoJob.repoPath,
        strictness: scanStrictness,
        allowlistText: allowlist.text,
        includeTags: params?.includeTags === true,
        revisions: Array.isArray(params.revisions) ? params.revisions.map((revision) => String(revision || '')).slice(0, 8) : undefined,
        excludeRemote: typeof params.excludeRemote === 'string' ? params.excludeRemote : undefined,
        pushArgs: Array.isArray(params.pushArgs) ? normalizePushArgs(params.pushArgs) : undefined,
        ...scopeOptions,
        signal: controller.signal,
        onScanProgress: (progress) => {
          emitJobEvent(event.sender, {
            id: jobId,
            operation,
            status: 'progress',
            message: nativeMessage('secretScan.checkedLines', { checkedLines: progress.checkedLines }),
            details: { ...progressContext, checkedLines: progress.checkedLines, secretScan: progress },
            timestamp: Date.now(),
          });
        },
      });
      await pushScanScope?.assertCurrent(false);
      allowlistReader.assertVersion(repoJob.repoPath, allowlist.version);
      if (scanStrictness !== readSettingsWithMigration().secretScanStrictness) throw new NativeMessageError(PUSH_STATE_CHANGED_ERROR);
      ensureActive();

      const stateFingerprintAfter = bindsPushState ? await readPushStateFingerprint(gitService, repoJob.repoPath, allowlistReader, immutablePlan) : null;
      repoJob.ensureActive();
      if (stateFingerprintBefore !== stateFingerprintAfter) {
        throw new NativeMessageError(PUSH_STATE_CHANGED_ERROR);
      }

      const findingCount = result.findings.length;
      if (params.recordRendererScan && Array.isArray(params.pushArgs) && stateFingerprintAfter && !result.historyScanIncomplete) {
        const scanRecord: CompletedRendererScan = {
          repoKey: repositoryPathKey(repoJob.repoPath),
          argsKey: pushArgsKey(params.pushArgs),
          stateFingerprint: stateFingerprintAfter,
          strictness: scanStrictness,
          senderId: senderIdOf(event),
          expiresAt: Date.now() + 120_000,
          hasFindings: findingCount > 0,
          immutablePlan,
          verifyRemote: async (checkRemote = true) => {
            if (scanStrictness !== readSettingsWithMigration().secretScanStrictness) throw new NativeMessageError(PUSH_STATE_CHANGED_ERROR);
            await pushScanScope?.assertCurrent(checkRemote);
            allowlistReader.assertVersion(repoJob.repoPath, allowlist.version);
          },
        };
        completedRendererScan = scanRecord;
        if (!scanRecord.hasFindings) secretScanPushApproval = scanRecord;
      }
      const filesWithFindings = new Set(result.findings.map((item) => item.filePath)).size;
      emitJobEvent(event.sender, {
        id: jobId,
        operation,
        status: 'done',
        message:
          findingCount > 0
            ? nativeMessage('secretScan.hits', { count: findingCount, fileCount: filesWithFindings })
            : nativeMessage('backend.secretScanCommitGuard.secretScanFinishedNoHits'),
        details: {
          ...progressContext,
          secretScan: completedScanProgress(result),
          strictness: result.strictness,
          findingCount,
          filesWithFindings,
          checkedLines: result.stats.checkedLines,
          stagedLines: result.stats.stagedLines,
          toPushLines: result.stats.toPushLines,
          tagLines: result.stats.tagLines,
          notes: result.notes,
        },
        timestamp: Date.now(),
      });

      return { success: true as const, data: result, stateFingerprint: stateFingerprintAfter };
    } catch (error: any) {
      const cancelled = controller.signal.aborted;
      const safeError =
        error instanceof NativeMessageError && (error.nativeKey === PUSH_STATE_CHANGED_ERROR || error.nativeKey === PUSH_STATE_VERIFICATION_ERROR)
          ? nativeErrorMessage(error)
          : cancelled
            ? nativeMessage('output.secretScanPushGuard.secretScanCancelled')
            : error?.name === 'AbortError'
              ? nativeMessage('output.secretScanPushGuard.secretScanFailedBecauseRequiredGitReadInterrupted')
              : redactGitSensitiveText(
                  (error instanceof Error ? nativeErrorMessage(error) : error?.message) || nativeMessage('output.secretScanCommitGuard.secretScanFailed'),
                );
      emitJobEvent(event.sender, {
        id: jobId,
        operation,
        status: cancelled ? 'cancelled' : 'failed',
        message: safeError,
        details: progressContext,
        timestamp: Date.now(),
      });
      return { success: false as const, error: safeError };
    } finally {
      repoJob.complete();
      resumePreflight();
      if (activeSecretScanController === controller) activeSecretScanController = null;
    }
  };

  const requirePushSecretScanApproval: SecretScanPushGuard['requirePushSecretScanApproval'] = async (event, rawArgs, expectedRepoPath) => {
    const settings = readSettingsWithMigration();
    if (!settings?.secretScanBeforePushEnabled) return null;

    const argsKey = pushArgsKey(rawArgs);
    const expectedRepoKey = repositoryPathKey(expectedRepoPath);

    // In-app UI already confirmed after its own scan; consume the one-shot
    // bypass only if it was granted for exactly this push (same sender window,
    // active repository, arguments and repository-state fingerprint).
    const approval = secretScanPushApproval;
    secretScanPushApproval = null;
    if (
      approval &&
      Date.now() < approval.expiresAt &&
      approval.senderId === senderIdOf(event) &&
      approval.repoKey === expectedRepoKey &&
      approval.repoKey === activeRepoKey() &&
      approval.argsKey === argsKey &&
      approval.strictness === settings.secretScanStrictness
    ) {
      try {
        const currentFingerprint = await readPushStateFingerprint(gitService, expectedRepoPath, allowlistReader, approval.immutablePlan);
        requireActiveRepositoryPath(expectedRepoPath, gitService.getRepoPath(), 'git:command push secret-scan approval');
        if (currentFingerprint === approval.stateFingerprint) {
          await approval.verifyRemote?.();
          return null;
        }
        return { success: false, error: nativeMessage(PUSH_STATE_CHANGED_ERROR) };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? redactGitSensitiveText(nativeErrorMessage(error)) : nativeMessage(PUSH_STATE_VERIFICATION_ERROR),
        };
      }
    }

    const scanResult = await scanPushSecrets(event, {
      includeTags: rawArgs.some((arg) => arg === '--tags' || arg === '--follow-tags'),
      repoPath: expectedRepoPath,
      pushArgs: rawArgs,
    });
    if (!scanResult.success || !scanResult.data) return scanResult as { success: false; error: string };
    if (scanResult.data.historyScanIncomplete)
      return { success: false, error: nativeMessage('backend.secretScanPushGuard.pushHistoryCouldNotFullyScannedRunSecret') };
    if (scanResult.data.findings.length === 0) return null;

    try {
      requireActiveRepositoryPath(expectedRepoPath, gitService.getRepoPath(), 'git:command push secret-scan approval');
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.secretScanPushGuard.requestedRepositoryNotActiveRepository'),
      };
    }

    return { success: false, error: nativeMessage('backend.secretScanPushGuard.potentialSecretsWereDetectedConfirmInAppDialog') };
  };

  handleNativeRequest(
    IpcChannel.GitScanPushSecrets,
    async (event: any, params: { includeTags?: unknown; repoPath?: unknown; pushArgs?: unknown; progressId?: unknown } = {}) => {
      if (typeof params.repoPath !== 'string' || !params.repoPath.trim()) {
        return { success: false, error: nativeMessage('backend.git.repositoryPathRequired') };
      }
      const result = await scanPushSecrets(event, {
        includeTags: params.includeTags,
        repoPath: params.repoPath,
        pushArgs: params.pushArgs,
        progressId: params.progressId,
        recordRendererScan: true,
      });
      return result.success ? { success: true, data: result.data } : result;
    },
  );

  handleNativeRequest(IpcChannel.GitApproveSecretScanPush, async (event: any, pushArgs: unknown, requestedRepoPath?: unknown) => {
    if (typeof requestedRepoPath !== 'string' || !requestedRepoPath.trim()) {
      return { success: false };
    }
    let repoPath: string;
    try {
      repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitApproveSecretScanPush);
    } catch {
      return { success: false };
    }
    const rawArgs = Array.isArray(pushArgs) ? pushArgs : [];
    const scan = completedRendererScan;
    completedRendererScan = null;
    if (
      !scan ||
      !scan.hasFindings ||
      scan.expiresAt <= Date.now() ||
      scan.senderId !== senderIdOf(event) ||
      scan.repoKey !== repositoryPathKey(repoPath) ||
      scan.argsKey !== pushArgsKey(rawArgs) ||
      scan.strictness !== readSettingsWithMigration().secretScanStrictness
    ) {
      return { success: false };
    }
    let stateFingerprint: string;
    try {
      stateFingerprint = await readPushStateFingerprint(gitService, repoPath, allowlistReader, scan.immutablePlan);
      requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), IpcChannel.GitApproveSecretScanPush);
      await scan.verifyRemote?.(false);
    } catch {
      return { success: false };
    }
    if (stateFingerprint !== scan.stateFingerprint) return { success: false };
    secretScanPushApproval = {
      repoKey: repositoryPathKey(repoPath),
      argsKey: pushArgsKey(rawArgs),
      stateFingerprint,
      strictness: scan.strictness,
      senderId: senderIdOf(event),
      expiresAt: Date.now() + 120_000,
      verifyRemote: scan.verifyRemote,
      immutablePlan: scan.immutablePlan,
    };
    return { success: true };
  });

  handleNativeRequest(IpcChannel.GitCancelSecretScan, async (_event: unknown, requestedRepoPath?: unknown) => {
    if (typeof requestedRepoPath !== 'string' || !requestedRepoPath.trim()) {
      return { success: false, cancelled: false, error: nativeMessage('backend.git.repositoryPathRequired') };
    }
    try {
      requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitCancelSecretScan);
    } catch (error: unknown) {
      return {
        success: false,
        cancelled: false,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.secretScanPushGuard.requestedRepositoryNotActiveRepository'),
      };
    }
    const cancelled = Boolean(activeSecretScanController);
    activeSecretScanController?.abort();
    return { success: true, cancelled };
  });

  return {
    configurePreflight: (preparation) => preflight.configure(preparation),
    createPushPolicyVerifier: async (repoPath) => {
      if (!readSettingsWithMigration().secretScanBeforePushEnabled) return () => {};
      const policy = await allowlistReader.prepare(repoPath);
      return () => allowlistReader.assertVersion(repoPath, policy.version);
    },
    requirePushSecretScanApproval,
    setPushScanResolver: (resolve) => {
      resolvePushScan = resolve;
    },
    setActiveRepository: (repoPath) => preflight.setActiveRepository(repoPath),
    abortActiveScan: () => {
      preflight.setActiveRepository(null);
      completedRendererScan = null;
      secretScanPushApproval = null;
      activeSecretScanController?.abort();
    },
  };
}
