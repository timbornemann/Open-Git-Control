import { readNativeLanguage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { toolExecutable, toolEnvironment } from '../system-tools/toolRuntime';
import { createRepoUnavailableErrorMessage } from '../../src/shared/git/errors';
import { GitErrorFormatter, redactGitSensitiveText } from './GitErrorFormatter';
import { GitIndexLockRecovery, INDEX_LOCK_RETRY_MAX_ATTEMPTS } from './GitIndexLockRecovery';
import { isRepoPathAccessible } from './GitRepositoryPath';
import type { ExecFileAsyncRunner, GitExecFileOptions, GitProcessResult } from './GitProcessTypes';
import { createAbortError, readGitProcessErrorText } from './GitProcessTypes';

export class GitProcessExecutor {
  constructor(
    private readonly execFileAsyncRunner: ExecFileAsyncRunner,
    private readonly lockRecovery: GitIndexLockRecovery = new GitIndexLockRecovery(),
    private readonly errorFormatter: GitErrorFormatter = new GitErrorFormatter(),
  ) {}

  async runResult(repoPath: string, args: string[], options: GitExecFileOptions): Promise<GitProcessResult> {
    try {
      const result = await this.execFileAsyncRunner(toolExecutable('git'), args, { ...options, windowsHide: true, env: toolEnvironment(options.env) });
      return { ...result, exitCode: 0 };
    } catch (error: unknown) {
      if (options.signal?.aborted || readGitProcessErrorText(error, 'name') === 'AbortError')
        throw createAbortError('backend.gitScheduler.gitOperationAborted');
      const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
      if (typeof code !== 'number') throw this.errorFormatter.normalizeGitError(error, args);
      return {
        exitCode: code,
        stdout: redactGitSensitiveText(readGitProcessErrorText(error, 'stdout')),
        stderr: redactGitSensitiveText(readGitProcessErrorText(error, 'stderr')),
      };
    }
  }

  async run(repoPath: string, args: string[], execOptions: GitExecFileOptions, beforeAttempt?: () => void): Promise<string> {
    let retryAttempt = 0;

    while (true) {
      beforeAttempt?.();
      try {
        // A windowed Electron parent has no console to inherit. Keep polling,
        // interactive reads and retries from briefly opening a native console.
        const { stdout } = await this.execFileAsyncRunner(toolExecutable('git'), args, {
          ...execOptions,
          windowsHide: true,
          env: toolEnvironment(execOptions.env),
        });
        return stdout.trimEnd();
      } catch (error: unknown) {
        const errorName = readGitProcessErrorText(error, 'name');
        const errorCode = readGitProcessErrorText(error, 'code');
        if (execOptions.signal?.aborted || errorName === 'AbortError' || errorCode === 'ABORT_ERR') {
          throw createAbortError('backend.gitScheduler.gitOperationAborted');
        }

        if (errorCode === 'ENOENT' && !isRepoPathAccessible(repoPath)) {
          throw new Error(createRepoUnavailableErrorMessage(undefined, readNativeLanguage()));
        }

        if (errorCode === 'ENOENT' && /spawn\s+git\s+enoent/i.test(readGitProcessErrorText(error, 'message'))) {
          throw new NativeMessageError('backend.gitProcessExecutor.gitExecutableNotFoundInPATHSpawnGit');
        }

        if (!this.lockRecovery.isIndexLockError(error)) {
          throw this.errorFormatter.normalizeGitError(error, args);
        }

        if (this.lockRecovery.removeStaleIndexLockIfSafe(repoPath, args)) {
          continue;
        }

        if (retryAttempt >= INDEX_LOCK_RETRY_MAX_ATTEMPTS) {
          throw this.errorFormatter.normalizeGitError(error, args);
        }

        await sleep(this.lockRecovery.retryDelayMs(retryAttempt));
        retryAttempt += 1;
      }
    }
  }
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
