import { nativeMessage } from '../main-process/nativeMessage';
import { spawn } from 'node:child_process';
import { toolExecutable, toolEnvironment } from '../system-tools/toolRuntime';
import { commandArguments } from './GitCommandArguments';
import { gitProcessTree } from './GitProcessTree';
import { createAbortError } from './GitProcessTypes';
import { gitExitError } from './GitProcessFailure';
import { gitSpawnError } from './GitRepositoryPath';

/** Raw, bounded-memory output: unlike line streams this preserves NUL paths and binary objects. */
export function runGitChunkStream(
  repoPath: string,
  args: string[],
  onChunk: (chunk: Buffer) => void,
  signal: AbortSignal,
  input?: string | Buffer,
  envOverrides?: NodeJS.ProcessEnv,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(toolExecutable('git'), args, {
      cwd: repoPath,
      windowsHide: true,
      detached: process.platform !== 'win32',
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
      env: toolEnvironment(envOverrides),
    });
    const tree = gitProcessTree(child);
    let stderr = '';
    let failure: Error | undefined;
    let pending = Promise.resolve();
    const fail = (error: unknown) => {
      failure = error instanceof Error ? error : new Error(String(error));
      tree.stop();
    };
    signal.addEventListener('abort', tree.stop, { once: true });
    if (signal.aborted) tree.stop();
    child.stdout!.on('data', (chunk: Buffer) => {
      if (failure || signal.aborted) return;
      child.stdout!.pause();
      const current = pending
        .then(async () => {
          if (!failure && !signal.aborted) await (onChunk as (value: Buffer) => unknown)(chunk);
        })
        .catch(fail);
      pending = current;
      void current.then(() => {
        // Node resumes stdio itself when a child exits. Such final chunks must
        // still queue behind the consumer already writing the preceding chunk.
        if (pending === current) child.stdout!.resume();
      });
    });
    child.stderr!.on('data', (chunk: Buffer) => {
      if (stderr.length < 64 * 1024) stderr += chunk.toString('utf8');
    });
    child.once('error', (error) => {
      failure = gitSpawnError(error, repoPath);
    });
    child.once('close', async (code) => {
      signal.removeEventListener('abort', tree.stop);
      await pending;
      await tree.waitForStop();
      if (failure) reject(failure);
      else if (signal.aborted) reject(createAbortError('output.gitChunkStream.gitReadAborted'));
      else if (code !== 0) {
        const [command] = commandArguments(args);
        const message =
          command && /^[a-z][a-z0-9-]*$/.test(command)
            ? nativeMessage('output.gitChunkStream.gitValueFailedCode', { value: command, code })
            : nativeMessage('output.commitEditProcess.gitExitedCodeCode', { code });
        reject(gitExitError(stderr.trim(), code, message));
      } else resolve();
    });
    if (input !== undefined) {
      child.stdin!.on('error', () => {});
      child.stdin!.end(input);
    }
  });
}
