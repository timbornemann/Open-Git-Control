import { nativeMessage } from '../main-process/nativeMessage';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { toolExecutable, toolEnvironment } from '../system-tools/toolRuntime';
import { spawn } from 'node:child_process';
import { redactGitSensitiveText } from './GitErrorFormatter';
import { gitProcessTree } from './GitProcessTree';

/** Wait for the owned process tree to exit before cleaning an isolated worktree. */
export function runCommitEditProcess(cwd: string, args: string[], signal?: AbortSignal, envOverrides?: NodeJS.ProcessEnv): Promise<string> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(toolExecutable('git'), args, {
      cwd,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: toolEnvironment({ GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0', ...envOverrides }),
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let size = 0;
    let failure: Error | undefined;
    const { stop, waitForStop } = gitProcessTree(child);
    const collect = (target: Buffer[]) => (data: Buffer) => {
      size += data.length;
      if (size > 20 * 1024 * 1024) {
        failure = new NativeMessageError('backend.commitEditProcess.commitEditGitOutputExceededSizeLimit');
        stop();
      } else target.push(data);
    };
    child.stdout.on('data', collect(stdout));
    child.stderr.on('data', collect(stderr));
    child.once('error', (error) => {
      failure = error;
    });
    signal?.addEventListener('abort', stop, { once: true });
    if (signal?.aborted) stop();
    child.once('close', (code) => {
      signal?.removeEventListener('abort', stop);
      void waitForStop().then(() => {
        if (signal?.aborted) {
          const error = new NativeMessageError('backend.gitScheduler.gitOperationAborted');
          error.name = 'AbortError';
          reject(error);
        } else if (failure) reject(failure);
        else if (code !== 0)
          reject(
            new Error(redactGitSensitiveText(Buffer.concat(stderr).toString('utf8') || nativeMessage('output.commitEditProcess.gitExitedCodeCode', { code }))),
          );
        else resolve(Buffer.concat(stdout).toString('utf8').trimEnd());
      });
    });
  });
}
