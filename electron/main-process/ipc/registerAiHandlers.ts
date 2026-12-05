import { handleNativeRequest } from '../handleNativeRequest';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { nativeMessage, nativeErrorMessage } from '../nativeMessage';
import { normalizeAppLanguage, type AppLanguage } from '../../../src/shared/languages';
import { repositorySecretScanAllowlistService } from '../repositorySecretScanAllowlist';
import type { AiService, ReleaseCommitInput } from '../../AiService';
import type { SecretScanService } from '../../SecretScanService';
import type { AppSettings } from '../../settings';
import { createJobId } from '../gitCommandPolicy';
import { RepoJobCancelledError, repoJobRegistry as defaultRepoJobRegistry } from '../repoJobRegistry';
import type { RepoJobContext, RepoJobRegistry } from '../repoJobRegistry';
import type { JobEventPayload } from './jobEvents';
import { emitJobEvent } from './jobEvents';
import { IpcChannel } from '../../../src/types/ipcContract';
import { requireActiveRepositoryPath } from '../activeRepositoryAuthorization';
import { beginCommitProtection } from '../RepositoryCommitProtection';
import { normalizeReleaseNotesInstructions } from '../../../src/shared/releaseNotesInstructions';

type RegisterAiHandlersDeps = {
  aiService: AiService;
  readSettingsWithMigration: () => AppSettings;
  getGeminiApiKeyFromSecureStore: () => string;
  getOpenAiApiKeyFromSecureStore: () => string;
  getActiveRepoPath: () => string | null;
  secretScanService: SecretScanService;
  repoJobRegistry?: RepoJobRegistry;
};

export function registerAiHandlers({
  aiService,
  readSettingsWithMigration,
  getGeminiApiKeyFromSecureStore,
  getOpenAiApiKeyFromSecureStore,
  getActiveRepoPath,
  secretScanService,
  repoJobRegistry = defaultRepoJobRegistry,
}: RegisterAiHandlersDeps): void {
  let currentAiAutoCommitJob: { id: string; repoPath: string; generation: number; cancelRequested: boolean } | null = null;
  let latestAiAutoCommitEvent: JobEventPayload | null = null;

  const emitAiAutoCommitEvent = (webContents: Electron.WebContents, payload: JobEventPayload): void => {
    latestAiAutoCommitEvent = payload;
    emitJobEvent(webContents, payload);
  };

  handleNativeRequest(IpcChannel.AiTestConnection, async () => {
    try {
      const settings = readSettingsWithMigration();
      const result = await aiService.testConnection(settings, getGeminiApiKeyFromSecureStore, getOpenAiApiKeyFromSecureStore);
      return { success: true, data: result };
    } catch (error: unknown) {
      const message = error instanceof Error ? nativeErrorMessage(error) : nativeMessage('autoCommit.connectionFailed');
      return { success: false, error: message };
    }
  });

  handleNativeRequest(IpcChannel.AiListModels, async () => {
    try {
      const settings = readSettingsWithMigration();
      const models = await aiService.listModels(settings, getGeminiApiKeyFromSecureStore, getOpenAiApiKeyFromSecureStore);
      return { success: true, data: models };
    } catch (error: unknown) {
      const message = error instanceof Error ? nativeErrorMessage(error) : nativeMessage('autoCommit.modelsFailed');
      return { success: false, error: message };
    }
  });

  handleNativeRequest(IpcChannel.AiGenerateCommitMessage, async (_event, params: { notes?: string }) => {
    try {
      const notes = String(params?.notes || '').trim();
      if (!notes) {
        return { success: false, error: nativeMessage('autoCommit.describeChanges') };
      }

      const settings = readSettingsWithMigration();
      const message = await aiService.generateCommitMessageFromUserNotes(settings, getGeminiApiKeyFromSecureStore, { notes }, getOpenAiApiKeyFromSecureStore);

      return { success: true, data: message };
    } catch (error: unknown) {
      const message = error instanceof Error ? nativeErrorMessage(error) : nativeMessage('autoCommit.generationFailed');
      return { success: false, error: message };
    }
  });

  handleNativeRequest(IpcChannel.AiGenerateCommitMessageFromStaged, async (_event, params: { repoPath: string; notes: string }) => {
    let job: RepoJobContext | undefined;
    try {
      if (typeof params?.repoPath !== 'string' || !params.repoPath.trim())
        return { success: false, error: nativeMessage('backend.git.repositoryPathRequired') };
      const repo = requireActiveRepositoryPath(params?.repoPath, getActiveRepoPath(), IpcChannel.AiGenerateCommitMessageFromStaged);
      job = repoJobRegistry.begin(repo);
      const message = await aiService.generateCommitMessageFromStaged(
        repo,
        typeof params?.notes === 'string' ? params.notes : '',
        readSettingsWithMigration(),
        getGeminiApiKeyFromSecureStore,
        getOpenAiApiKeyFromSecureStore,
        job.signal,
      );
      return { success: true, data: job.signal.aborted ? null : message };
    } catch (error) {
      if (job?.signal.aborted) return { success: true, data: null };
      return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('autoCommit.generationFailed') };
    } finally {
      job?.complete();
    }
  });

  handleNativeRequest(IpcChannel.GitAiAutoCommit, async (event: any, params: { repoPath?: unknown } = {}) => {
    const webContents = event.sender;
    let repoPath: string;
    try {
      repoPath = requireActiveRepositoryPath(params?.repoPath, getActiveRepoPath(), IpcChannel.GitAiAutoCommit);
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.ai.noRepositorySelected') };
    }

    if (currentAiAutoCommitJob) {
      const message = nativeMessage('autoCommit.alreadyRunning');
      // Do NOT emit through emitAiAutoCommitEvent here: that would overwrite the
      // tracked latest event of the STILL-RUNNING job with a 'failed' status
      // (its id), making the running job disappear from the UI. Only the caller
      // of this duplicate start needs to learn it was rejected, via the return.
      return { success: false, error: message };
    }

    const releaseProtection = beginCommitProtection(repoPath);
    if (!releaseProtection) return { success: false, error: nativeMessage('protection.busy') };
    const jobId = createJobId('git-aiAutoCommit');
    const repoJob = repoJobRegistry.begin(repoPath);
    currentAiAutoCommitJob = { id: jobId, repoPath: repoJob.repoPath, generation: repoJob.generation, cancelRequested: false };

    emitAiAutoCommitEvent(webContents, {
      id: jobId,
      operation: IpcChannel.GitAiAutoCommit,
      status: 'start',
      message: nativeMessage('autoCommit.started'),
      details: { phase: 'snapshot', mode: 'normal', repoPath: repoJob.repoPath, generation: repoJob.generation },
      timestamp: Date.now(),
    });

    try {
      const settings = readSettingsWithMigration();
      const allowlist = settings.secretScanBeforeCommitEnabled ? await repositorySecretScanAllowlistService.prepare(repoJob.repoPath) : null;
      const verifySecretScanContext = () => {
        repoJob.ensureActive();
        if (allowlist) repositorySecretScanAllowlistService.assertVersion(repoJob.repoPath, allowlist.version);
      };
      verifySecretScanContext();
      const result = await aiService.runAutoCommitWithOptions(
        repoJob.repoPath,
        settings,
        getGeminiApiKeyFromSecureStore,
        (update) => {
          repoJob.ensureActive();
          emitAiAutoCommitEvent(webContents, {
            id: jobId,
            operation: IpcChannel.GitAiAutoCommit,
            status: 'progress',
            message: update.message,
            ...(typeof update.progress === 'number' ? { progress: update.progress } : {}),
            details: update.details
              ? { ...update.details, phase: update.phase, repoPath: repoJob.repoPath, generation: repoJob.generation }
              : { phase: update.phase, repoPath: repoJob.repoPath, generation: repoJob.generation },
            timestamp: Date.now(),
          });
        },
        () => repoJob.signal.aborted || (currentAiAutoCommitJob?.id === jobId && currentAiAutoCommitJob.cancelRequested),
        getOpenAiApiKeyFromSecureStore,
        {
          signal: repoJob.signal,
          verifySecretScanContext,
          beforeCommit: async (privateIndexPath, baseTree) => {
            repoJob.ensureActive();
            if (!settings.secretScanBeforeCommitEnabled) return;
            const scan = await secretScanService.scanStagedDiffs({
              repoPath: repoJob.repoPath,
              strictness: settings.secretScanStrictness,
              allowlistText: allowlist?.text ?? '',
              signal: repoJob.signal,
              envOverrides: { GIT_INDEX_FILE: privateIndexPath, GIT_OPTIONAL_LOCKS: '0' },
              stagedBaseTree: baseTree,
            });
            verifySecretScanContext();
            if (scan.historyScanIncomplete) throw new NativeMessageError('backend.ai.gitLFSContentCouldNotFullyScannedScan', { scan: scan.notes.join(' ') });
            if (scan.findings.length > 0) {
              throw new NativeMessageError('backend.ai.potentialSecretsWereDetectedInAICommitSnapshot');
            }
          },
        },
      );
      const terminalStatus = result.outcome === 'cancelled' ? 'cancelled' : result.outcome === 'partial' ? 'failed' : 'done';
      emitAiAutoCommitEvent(webContents, {
        id: jobId,
        operation: IpcChannel.GitAiAutoCommit,
        status: terminalStatus,
        message: result.summary || nativeMessage('autoCommit.finished'),
        details: {
          phase: terminalStatus,
          groups: result.groups,
          outcome: result.outcome,
          metrics: result.metrics,
          mode: result.modeTransitions[result.modeTransitions.length - 1] || 'normal',
          repoPath: repoJob.repoPath,
          generation: repoJob.generation,
          processedFiles: result.processedFiles,
          remainingFiles: result.remainingFiles,
          totalCommits: result.commitPlanStats.totalCommits,
        },
        timestamp: Date.now(),
      });

      return { success: true, data: result };
    } catch (error: unknown) {
      const message = error instanceof Error ? nativeErrorMessage(error) : nativeMessage('autoCommit.failedRequest');
      const cancelRequested = currentAiAutoCommitJob?.id === jobId && currentAiAutoCommitJob.cancelRequested;
      const wasRepoSwitchCancel = error instanceof RepoJobCancelledError || (repoJob.signal.aborted && !cancelRequested);
      const wasUserCancel = cancelRequested;
      const wasCancelled = wasRepoSwitchCancel || wasUserCancel;
      const cancelMessage = wasRepoSwitchCancel ? nativeMessage('autoCommit.repoChanged') : nativeMessage('autoCommit.cancelled');

      emitAiAutoCommitEvent(webContents, {
        id: jobId,
        operation: IpcChannel.GitAiAutoCommit,
        status: wasCancelled ? 'cancelled' : 'failed',
        message: wasCancelled ? cancelMessage : message,
        details: { phase: wasCancelled ? 'cancelled' : 'failed', mode: 'normal', repoPath: repoJob.repoPath, generation: repoJob.generation },
        timestamp: Date.now(),
      });

      return { success: false, error: wasCancelled ? cancelMessage : message, ...(wasCancelled ? { cancelled: true } : {}) };
    } finally {
      releaseProtection();
      repoJob.complete();
      if (currentAiAutoCommitJob?.id === jobId) {
        currentAiAutoCommitJob = null;
      }
    }
  });

  handleNativeRequest(IpcChannel.GitCancelAiAutoCommit, async (event: any) => {
    if (!currentAiAutoCommitJob) {
      return { success: true, canceled: false };
    }
    currentAiAutoCommitJob.cancelRequested = true;
    const previousDetails =
      latestAiAutoCommitEvent?.id === currentAiAutoCommitJob.id && latestAiAutoCommitEvent.details && typeof latestAiAutoCommitEvent.details === 'object'
        ? latestAiAutoCommitEvent.details
        : {};

    const phase = typeof previousDetails.phase === 'string' ? previousDetails.phase : 'snapshot';
    const mode = typeof previousDetails.mode === 'string' ? previousDetails.mode : 'normal';

    emitAiAutoCommitEvent(event.sender, {
      id: currentAiAutoCommitJob.id,
      operation: IpcChannel.GitAiAutoCommit,
      status: 'progress',
      message: nativeMessage('autoCommit.cancelRequested'),
      details: {
        ...previousDetails,
        phase,
        mode,
        repoPath: currentAiAutoCommitJob.repoPath,
        generation: currentAiAutoCommitJob.generation,
        cancelRequested: true,
      },
      timestamp: Date.now(),
    });
    return { success: true, canceled: true };
  });

  handleNativeRequest(IpcChannel.GitGetAiAutoCommitState, async () => {
    if (
      !currentAiAutoCommitJob ||
      latestAiAutoCommitEvent?.id !== currentAiAutoCommitJob.id ||
      latestAiAutoCommitEvent.status === 'done' ||
      latestAiAutoCommitEvent.status === 'failed' ||
      latestAiAutoCommitEvent.status === 'cancelled'
    ) {
      return { success: true, data: null };
    }
    return { success: true, data: latestAiAutoCommitEvent };
  });

  handleNativeRequest(
    IpcChannel.AiGenerateReleaseNotes,
    async (
      _event,
      params: {
        tagName: string;
        releaseName: string;
        lastReleaseTag?: string | null;
        commits: ReleaseCommitInput[];
        repositoryHtmlUrl?: string | null;
        language: AppLanguage;
        versionBump?: 'major' | 'minor' | 'patch';
        hints?: string[];
        projectInstructions?: string;
        releaseInstructions?: string;
      },
    ) => {
      try {
        const tagName = String(params?.tagName || '').trim();
        const releaseName = String(params?.releaseName || '').trim();
        const versionBump = params?.versionBump === 'major' || params?.versionBump === 'minor' ? params.versionBump : 'patch';
        const commits = Array.isArray(params?.commits) ? params.commits.slice(0, 400) : [];
        const hints = Array.isArray(params?.hints)
          ? params.hints.filter((hint): hint is string => typeof hint === 'string' && hint.trim().length > 0).slice(0, 12)
          : [];

        if (!tagName) {
          return { success: false, error: nativeMessage('github.release.tagRequired') };
        }
        if (!releaseName) {
          return { success: false, error: nativeMessage('github.release.nameRequired') };
        }

        const settings = readSettingsWithMigration();
        const preferredLanguage = normalizeAppLanguage(settings.aiCommitMessageLanguage, settings.language);
        const language = normalizeAppLanguage(params?.language, preferredLanguage);
        const generated = await aiService.generateReleaseNotes(
          settings,
          getGeminiApiKeyFromSecureStore,
          {
            tagName,
            releaseName,
            lastReleaseTag: params?.lastReleaseTag || null,
            commits,
            repositoryHtmlUrl: typeof params?.repositoryHtmlUrl === 'string' ? params.repositoryHtmlUrl : null,
            language,
            versionBump,
            hints,
            projectInstructions: normalizeReleaseNotesInstructions(params?.projectInstructions),
            releaseInstructions: normalizeReleaseNotesInstructions(params?.releaseInstructions),
          },
          getOpenAiApiKeyFromSecureStore,
        );

        return { success: true, data: generated };
      } catch (error: any) {
        return { success: false, error: (error instanceof Error ? nativeErrorMessage(error) : error?.message) || nativeMessage('autoCommit.releaseFailed') };
      }
    },
  );
}
