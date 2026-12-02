import { handleNativeRequest } from '../handleNativeRequest';
import { nativeMessage, nativeErrorMessage } from '../nativeMessage';
import { NativeMessageError } from '../../../src/shared/nativeTranslation';
import { toolExecutable } from '../../system-tools/toolRuntime';
import type { CommitStatsService } from '../../CommitStatsService';
import type { GitService } from '../../GitService';
import type { SecretScanService } from '../../SecretScanService';
import type { WorkingTreeService } from '../../WorkingTreeService';
import type { AppSettings } from '../../settings';
import { redactGitSensitiveText } from '../../git/GitErrorFormatter';
import { branchGitFailure, type RepositoryHeadService } from '../../git/RepositoryHeadService';
import { IpcChannel } from '../../../src/types/ipcContract';
import { createJobId, normalizeCommandArgs } from '../gitCommandPolicy';
import { registerGitDiffPreviewHandler } from './git/registerGitDiffPreviewHandler';
import { registerDiffLineSelectionHandler } from './git/registerDiffLineSelectionHandler';
import { registerUntrackFilesHandlers } from './git/registerUntrackFilesHandlers';
import { repoJobRegistry as defaultRepoJobRegistry } from '../repoJobRegistry';
import type { RepoJobRegistry } from '../repoJobRegistry';
import { handleGitCommand } from './gitCommandRouter';
import { registerGitStagingHandler } from './git/registerGitStagingHandler';
import { registerGitFileHandlers } from './git/registerGitFileHandlers';
import { registerGitHistoryHandlers } from './git/registerGitHistoryHandlers';
import { registerGitOperationStateHandler } from './git/registerGitOperationStateHandler';
import { registerRepositoryActivityHandler } from './git/registerRepositoryActivityHandler';
import { registerCommitMessageEditHandlers } from './git/registerCommitMessageEditHandlers';
import { registerSecretScanPushGuard, type SecretScanPushGuard } from './git/secretScanPushGuard';
import { registerSecretScanCommitGuard } from './git/secretScanCommitGuard';
import { emitJobEvent, sendToWebContents } from './jobEvents';
import { normalizeInteractiveRebaseTodo } from '../../git/RebaseService';
import { repositoryPathKey, requireActiveRepositoryPath } from '../activeRepositoryAuthorization';
import { readStoreData } from '../repoStore';
import { normalizeRepositoryInitializationOptions, scaffoldInitializedRepository } from '../../git/RepositoryScaffolding';
import { beginCommitProtection, ensureCommitProtectionIsIdle } from '../RepositoryCommitProtection';
import { recoverAutoCommitAtPath } from '../../ai/AutoCommitJournal';

type RegisterGitHandlersDeps = {
  gitService: GitService;
  secretScanService: SecretScanService;
  commitStatsService: CommitStatsService;
  workingTreeService: WorkingTreeService;
  heads?: RepositoryHeadService;
  readSettingsWithMigration: () => AppSettings;
  repoJobRegistry?: RepoJobRegistry;
  readStoredRepoPaths?: () => string[];
};

export function registerGitHandlers({
  gitService,
  secretScanService,
  commitStatsService,
  workingTreeService,
  heads,
  readSettingsWithMigration,
  repoJobRegistry = defaultRepoJobRegistry,
  readStoredRepoPaths = () => readStoreData().repos.map((repo) => repo.path),
}: RegisterGitHandlersDeps): SecretScanPushGuard {
  const isCommitCommand = (commandName: unknown): boolean =>
    String(commandName || '')
      .trim()
      .toLowerCase() === 'commit';
  const gitCommandAction = (channel: IpcChannel.GitCommand | IpcChannel.GitCommandForRepo, commandName: unknown): string =>
    `${channel}: ${String(commandName || '').trim() || nativeMessage('authorization.notProvided')}`;

  const secretScanPushGuard = registerSecretScanPushGuard({
    gitService,
    secretScanService,
    readSettingsWithMigration,
    repoJobRegistry,
  });
  const secretScanCommitGuard = registerSecretScanCommitGuard({
    gitService,
    secretScanService,
    readSettingsWithMigration,
    repoJobRegistry,
  });

  const resetWorkingTreeWatches = registerGitHistoryHandlers({ gitService, commitStatsService, workingTreeService, heads });
  registerGitFileHandlers({ gitService, readStoredRepoPaths, ensureWriteAllowed: ensureCommitProtectionIsIdle, heads });
  registerGitOperationStateHandler({ gitService });
  registerDiffLineSelectionHandler(gitService);
  registerUntrackFilesHandlers(gitService, repoJobRegistry);
  registerRepositoryActivityHandler({ gitService, readStoredRepoPaths, heads });
  const commitMessageEdits = registerCommitMessageEditHandlers({ gitService, repoJobRegistry, beginCommitProtection, ensureCommitProtectionIsIdle });

  handleNativeRequest(IpcChannel.GitResolveRepoPath, async (_event: any, repoPath: string) => {
    toolExecutable('git');
    const requestedRepoPath = String(repoPath || '').trim();
    if (!requestedRepoPath) throw new NativeMessageError('backend.git.repositoryPathRequired');
    return gitService.resolveRepositoryPathAsync(requestedRepoPath);
  });

  handleNativeRequest(IpcChannel.GitSetRepo, async (_event: any, repoPath: string) => {
    toolExecutable('git');
    const requestedRepoPath = String(repoPath || '').trim();
    if (!requestedRepoPath) throw new NativeMessageError('backend.git.repositoryPathRequired');
    commitStatsService.interruptBackgroundWork();
    await gitService.setRepoPathAsync(requestedRepoPath);
    resetWorkingTreeWatches();
    workingTreeService.setActiveRepo();
    const activeRepoPath = gitService.getRepoPath() || requestedRepoPath;
    repoJobRegistry.cancelForRepoChange(activeRepoPath);
    await commitMessageEdits.recover(activeRepoPath);
    try {
      const recovered = await recoverAutoCommitAtPath(gitService, activeRepoPath);
      if (recovered)
        emitJobEvent(_event.sender, {
          id: createJobId('ai-recovery'),
          operation: IpcChannel.GitAiAutoCommit,
          status: 'done',
          message: nativeMessage('backend.git.interruptedAICommitRecoveredNoAdditionalCommitCreated'),
          details: { repoPath: activeRepoPath, phase: 'done' },
          timestamp: Date.now(),
        });
    } catch (error) {
      emitJobEvent(_event.sender, {
        id: createJobId('ai-recovery'),
        operation: IpcChannel.GitAiAutoCommit,
        status: 'failed',
        message: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.git.aiCommitRecoveryNeedsInspection'),
        details: { repoPath: activeRepoPath, phase: 'failed' },
        timestamp: Date.now(),
      });
    }
    secretScanPushGuard.abortActiveScan();
    secretScanPushGuard.setActiveRepository?.(activeRepoPath);
    secretScanCommitGuard.clearApprovals();
    commitStatsService.setActiveRepo(activeRepoPath);
    return activeRepoPath;
  });

  handleNativeRequest(IpcChannel.GitClearRepo, async () => {
    resetWorkingTreeWatches();
    commitStatsService.interruptBackgroundWork();
    workingTreeService.setActiveRepo();
    repoJobRegistry.cancelForRepoChange(null);
    secretScanPushGuard.abortActiveScan();
    secretScanCommitGuard.clearApprovals();
    gitService.clearRepoPath();
    commitStatsService.setActiveRepo('');
    return true;
  });

  handleNativeRequest(
    IpcChannel.GitCreateCommit,
    async (
      event: any,
      params: {
        repoPath?: unknown;
        title?: unknown;
        description?: unknown;
        amend?: unknown;
        signoff?: unknown;
        allowEmpty?: unknown;
      } = {},
    ) => {
      const jobId = createJobId('git-commit');
      emitJobEvent(event.sender, {
        id: jobId,
        operation: 'git:commit',
        status: 'start',
        timestamp: Date.now(),
      });

      try {
        const repoPath = requireActiveRepositoryPath(params.repoPath, gitService.getRepoPath(), IpcChannel.GitCreateCommit);
        const releaseCommitProtection = beginCommitProtection(repoPath);
        if (!releaseCommitProtection) return { success: false, error: nativeMessage('protection.busy') };
        try {
          const scanBlock = await secretScanCommitGuard.requireCommitSecretScanApproval(event, repoPath);
          if (scanBlock) {
            emitJobEvent(event.sender, {
              id: jobId,
              operation: 'git:commit',
              status: 'failed',
              message: scanBlock.error,
              timestamp: Date.now(),
            });
            return scanBlock;
          }
          await heads?.read(repoPath, { requestedKind: 'interactive' });
          requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), IpcChannel.GitCreateCommit);
          const data = await gitService.commits.commitWithMessageAtPath(repoPath, {
            title: String(params.title || ''),
            description: String(params.description || ''),
            amend: params.amend === true,
            signoff: params.signoff === true,
            allowEmpty: params.allowEmpty === true,
          });
          emitJobEvent(event.sender, {
            id: jobId,
            operation: 'git:commit',
            status: 'done',
            timestamp: Date.now(),
          });
          return { success: true, data };
        } finally {
          releaseCommitProtection();
        }
      } catch (error: any) {
        const safeError = redactGitSensitiveText(
          (error instanceof Error ? nativeErrorMessage(error) : error?.message) || nativeMessage('output.git.commitFailed'),
        );
        emitJobEvent(event.sender, {
          id: jobId,
          operation: 'git:commit',
          status: 'failed',
          message: safeError,
          timestamp: Date.now(),
        });
        return { ...branchGitFailure(error), error: safeError };
      }
    },
  );

  handleNativeRequest(IpcChannel.GitScanCommitSecrets, async (event: any, params: { repoPath?: unknown } = {}) => {
    if (typeof params.repoPath !== 'string' || !params.repoPath.trim()) {
      return { success: false, error: nativeMessage('backend.git.repositoryPathRequired') };
    }
    return secretScanCommitGuard.scanCommitSecrets(event, { repoPath: params.repoPath, recordRendererScan: true });
  });

  handleNativeRequest(IpcChannel.GitApproveSecretScanCommit, async (event: any, requestedRepoPath?: unknown) => {
    if (typeof requestedRepoPath !== 'string' || !requestedRepoPath.trim()) return { success: false };
    return secretScanCommitGuard.approveSecretScanCommit(event, requestedRepoPath);
  });

  registerGitStagingHandler(gitService, commitStatsService, heads);

  registerGitDiffPreviewHandler({ gitService, commitStatsService });

  handleNativeRequest(IpcChannel.GitCommand, async (event: any, commandName: unknown, ...rawArgs: unknown[]) => {
    let repoPath: string;
    try {
      repoPath = requireActiveRepositoryPath(undefined, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommand, commandName));
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.ai.noRepositorySelected') };
    }
    if (commandName === 'push') {
      try {
        normalizeCommandArgs('push', rawArgs);
      } catch (error: unknown) {
        return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.git.invalidPushArguments') };
      }
      const scanBlock = await secretScanPushGuard.requirePushSecretScanApproval(event, rawArgs, repoPath);
      if (scanBlock) return scanBlock;
      try {
        requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommand, commandName));
      } catch (error: unknown) {
        return {
          success: false,
          error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.secretScanPushGuard.requestedRepositoryNotActiveRepository'),
        };
      }
    }
    if (!isCommitCommand(commandName)) {
      try {
        ensureCommitProtectionIsIdle(repoPath);
      } catch (error: unknown) {
        return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('protection.busy') };
      }
      return handleGitCommand(event, gitService, commandName, rawArgs, repoPath, heads);
    }
    const releaseCommitProtection = beginCommitProtection(repoPath);
    if (!releaseCommitProtection) return { success: false, error: nativeMessage('protection.busy') };
    try {
      const scanBlock = await secretScanCommitGuard.requireCommitSecretScanApproval(event, repoPath);
      if (scanBlock) return scanBlock;
      requireActiveRepositoryPath(repoPath, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommand, commandName));
      return await handleGitCommand(event, gitService, commandName, rawArgs, repoPath, heads);
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? redactGitSensitiveText(nativeErrorMessage(error)) : nativeMessage('backend.git.commitFailed') };
    } finally {
      releaseCommitProtection();
    }
  });

  handleNativeRequest(IpcChannel.GitCommandForRepo, async (event: any, requestedRepoPath: unknown, commandName: unknown, ...rawArgs: unknown[]) => {
    let repoPath: string;
    try {
      repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommandForRepo, commandName));
    } catch (error: unknown) {
      return {
        success: false,
        error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.secretScanPushGuard.requestedRepositoryNotActiveRepository'),
      };
    }
    if (commandName === 'push') {
      try {
        normalizeCommandArgs('push', rawArgs);
      } catch (error: unknown) {
        return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.git.invalidPushArguments') };
      }
      const scanBlock = await secretScanPushGuard.requirePushSecretScanApproval(event, rawArgs, repoPath);
      if (scanBlock) return scanBlock;
      try {
        requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommandForRepo, commandName));
      } catch (error: unknown) {
        return {
          success: false,
          error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('backend.secretScanPushGuard.requestedRepositoryNotActiveRepository'),
        };
      }
    }
    if (!isCommitCommand(commandName)) {
      try {
        ensureCommitProtectionIsIdle(repoPath);
      } catch (error: unknown) {
        return { success: false, error: error instanceof Error ? nativeErrorMessage(error) : nativeMessage('protection.busy') };
      }
      return handleGitCommand(event, gitService, commandName, rawArgs, repoPath, heads);
    }
    const releaseCommitProtection = beginCommitProtection(repoPath);
    if (!releaseCommitProtection) return { success: false, error: nativeMessage('protection.busy') };
    try {
      const scanBlock = await secretScanCommitGuard.requireCommitSecretScanApproval(event, repoPath);
      if (scanBlock) return scanBlock;
      requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), gitCommandAction(IpcChannel.GitCommandForRepo, commandName));
      return await handleGitCommand(event, gitService, commandName, rawArgs, repoPath, heads);
    } catch (error: unknown) {
      return { success: false, error: error instanceof Error ? redactGitSensitiveText(nativeErrorMessage(error)) : nativeMessage('backend.git.commitFailed') };
    } finally {
      releaseCommitProtection();
    }
  });

  handleNativeRequest(IpcChannel.GitInteractiveRebase, async (_event: any, baseHash: unknown, todoLines: unknown, requestedRepoPath?: unknown) => {
    try {
      const normalizedBase = String(baseHash || '').trim();
      if (!/^[0-9a-f]{7,64}$/i.test(normalizedBase)) {
        return { success: false, error: nativeMessage('backend.git.invalidBaseCommitHash') };
      }

      const normalizedTodo = normalizeInteractiveRebaseTodo(todoLines);

      const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitInteractiveRebase);
      ensureCommitProtectionIsIdle(repoPath);
      const data = await gitService.startInteractiveRebaseAtPath(repoPath, normalizedBase, normalizedTodo);
      return { success: true, data };
    } catch (error: any) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(
    IpcChannel.GitApplyPatch,
    async (_event: any, patch: unknown, options: { cached?: unknown; reverse?: unknown } = {}, requestedRepoPath?: unknown) => {
      try {
        const normalizedPatch = String(patch || '');
        if (!normalizedPatch.trim()) {
          return { success: false, error: nativeMessage('backend.git.patchEmpty') };
        }
        if (normalizedPatch.length > 2_000_000) {
          return { success: false, error: nativeMessage('backend.git.patchTooLarge') };
        }

        const repoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitApplyPatch);
        ensureCommitProtectionIsIdle(repoPath);
        const data = await gitService.applyPatchAtPath(repoPath, normalizedPatch, {
          cached: Boolean(options.cached),
          reverse: Boolean(options.reverse),
        });
        return { success: true, data };
      } catch (error: any) {
        return { success: false, error: nativeErrorMessage(error) };
      }
    },
  );

  handleNativeRequest(IpcChannel.GitStashBranch, async (event: any, params: { stashName?: unknown; branchName?: unknown; repoPath?: unknown } = {}) => {
    const jobId = createJobId('git-stash-branch');
    emitJobEvent(event.sender, {
      id: jobId,
      operation: 'git:stash-branch',
      status: 'start',
      timestamp: Date.now(),
    });

    try {
      const repoPath = requireActiveRepositoryPath(params.repoPath, gitService.getRepoPath(), IpcChannel.GitStashBranch);
      ensureCommitProtectionIsIdle(repoPath);
      const data = await gitService.createBranchFromStashAtPath(repoPath, String(params.stashName || ''), String(params.branchName || ''));
      emitJobEvent(event.sender, {
        id: jobId,
        operation: 'git:stash-branch',
        status: 'done',
        timestamp: Date.now(),
      });
      return { success: true, data };
    } catch (error: any) {
      emitJobEvent(event.sender, {
        id: jobId,
        operation: 'git:stash-branch',
        status: 'failed',
        message: nativeErrorMessage(error),
        timestamp: Date.now(),
      });
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(IpcChannel.GitRepoOriginUrl, async (_event: any, repoPath: string) => {
    try {
      const requestedRepoPath = String(repoPath || '').trim();
      if (!requestedRepoPath) throw new NativeMessageError('backend.git.repositoryPathRequired');

      let authorizedRepoPath: string;
      try {
        authorizedRepoPath = requireActiveRepositoryPath(requestedRepoPath, gitService.getRepoPath(), IpcChannel.GitRepoOriginUrl);
      } catch {
        // Sidebar origin reads may use inactive repositories, but only exact,
        // persisted main-owned paths. This exception never authorizes mutations.
        const requestedKey = repositoryPathKey(requestedRepoPath);
        const storedRepoPath = readStoredRepoPaths().find((storedPath) => repositoryPathKey(storedPath) === requestedKey);
        if (!storedRepoPath) throw new NativeMessageError('backend.repositoryActivityHandler.requestedRepositoryNotOpenRepository');
        authorizedRepoPath = storedRepoPath;
      }

      const url = await gitService.getRepoOriginUrl(authorizedRepoPath);
      return { success: true, data: url };
    } catch (error: any) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });

  handleNativeRequest(IpcChannel.GitClone, async (event, cloneUrl: string, targetDir: string, targetName?: string) => {
    const webContents = event.sender;
    const jobId = createJobId('git-clone');

    emitJobEvent(webContents, {
      id: jobId,
      operation: IpcChannel.GitClone,
      status: 'start',
      timestamp: Date.now(),
    });

    const result = await gitService.clone.cloneRepo(
      cloneUrl,
      targetDir,
      (line: string) => {
        // The window can be closed or reloaded mid-clone; use a guarded send so
        // a progress event after teardown does not crash the main process.
        sendToWebContents(webContents, IpcChannel.CloneProgress, line);
        emitJobEvent(webContents, {
          id: jobId,
          operation: IpcChannel.GitClone,
          status: 'progress',
          message: line,
          timestamp: Date.now(),
        });
      },
      targetName,
    );

    emitJobEvent(webContents, {
      id: jobId,
      operation: IpcChannel.GitClone,
      status: result.success ? 'done' : 'failed',
      message: result.error,
      timestamp: Date.now(),
    });

    return result;
  });

  handleNativeRequest(IpcChannel.GitInit, async (_event: any, repoPath: string, options?: unknown) => {
    try {
      const normalizedPath = String(repoPath || '').trim();
      if (!normalizedPath) {
        return { success: false, error: nativeMessage('backend.git.repositoryPathRequired') };
      }
      const initializationOptions = options === undefined ? null : normalizeRepositoryInitializationOptions(options);
      const out = await gitService.runCommandAtPath(normalizedPath, ['init']);
      const createdFiles = initializationOptions ? scaffoldInitializedRepository(normalizedPath, initializationOptions) : undefined;
      // Initializing an explicit target is not a repository-selection action.
      // The renderer performs a sequenced GitSetRepo only after this succeeds;
      // switching here could overwrite a newer user-selected repository while
      // `git init` was still running.
      return createdFiles ? { success: true, data: out, createdFiles } : { success: true, data: out };
    } catch (error: any) {
      return { success: false, error: nativeErrorMessage(error) };
    }
  });
  return secretScanPushGuard;
}
