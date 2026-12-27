import { GITHUB_SIGN_IN_SCOPES } from '../../src/shared/githubScopes';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { nativeMessage } from './nativeMessage';
import { toolExecutable, toolEnvironment } from '../system-tools/toolRuntime';
import { execFile } from 'child_process';
import { promisify } from 'util';

const GITHUB_CLI_INSTALL_URL = 'https://cli.github.com/';
const GITHUB_CLI_LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
const GITHUB_CLI_TOKEN_TIMEOUT_MS = 30 * 1000;
const DEFAULT_GITHUB_HOST = 'github.com';
const execFileAsync = promisify(execFile);

type ExecErrorLike = Error & {
  stderr?: string;
  stdout?: string;
  code?: string | number;
};

function formatExecError(error: unknown): string {
  if (typeof error === 'string') {
    return error.trim();
  }

  if (!(error instanceof Error)) {
    return nativeMessage('output.githubCliAuth.unknownCommandError');
  }

  const execError = error as ExecErrorLike;
  const stderr = typeof execError.stderr === 'string' ? execError.stderr.trim() : '';
  const stdout = typeof execError.stdout === 'string' ? execError.stdout.trim() : '';
  return stderr || stdout || error.message;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new Error(nativeMessage('github.auth.cliCancelled'));
  }
}

async function runGhCommand(args: string[], timeoutMs: number, signal?: AbortSignal): Promise<{ stdout: string; stderr: string }> {
  throwIfAborted(signal);
  const result = await execFileAsync(toolExecutable('github-cli'), args, {
    windowsHide: true,
    env: toolEnvironment(),
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    signal,
  });

  return {
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: typeof result.stderr === 'string' ? result.stderr : '',
  };
}

function normalizeGithubHost(value: string | null | undefined): string {
  const trimmed = String(value || '')
    .trim()
    .toLowerCase();
  if (!trimmed) return DEFAULT_GITHUB_HOST;
  return trimmed.replace(/^https?:\/\//, '').replace(/\/+$/, '') || DEFAULT_GITHUB_HOST;
}

async function readGithubCliToken(host: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const { stdout } = await runGhCommand(['auth', 'token', '--hostname', host], GITHUB_CLI_TOKEN_TIMEOUT_MS, signal);
    const token = stdout.trim();
    return token || null;
  } catch {
    throwIfAborted(signal);
    return null;
  }
}

export async function runGithubCliOneClickLogin(githubHost?: string | null, signal?: AbortSignal): Promise<{ accessToken: string }> {
  const host = normalizeGithubHost(githubHost);

  try {
    await runGhCommand(['--version'], GITHUB_CLI_TOKEN_TIMEOUT_MS, signal);
  } catch {
    throwIfAborted(signal);
    throw new Error(nativeMessage('github.auth.cliMissing', { url: GITHUB_CLI_INSTALL_URL }));
  }

  const existingToken = await readGithubCliToken(host, signal);
  if (existingToken) {
    return { accessToken: existingToken };
  }

  try {
    await runGhCommand(
      ['auth', 'login', '--hostname', host, '--web', '--git-protocol', 'https', '--scopes', GITHUB_SIGN_IN_SCOPES.join(',')],
      GITHUB_CLI_LOGIN_TIMEOUT_MS,
      signal,
    );
  } catch (error: unknown) {
    throwIfAborted(signal);
    const detail = formatExecError(error);
    throw new Error(nativeMessage('github.auth.cliError', { host, detail }));
  }

  const token = await readGithubCliToken(host, signal);
  if (!token) {
    throw new Error(nativeMessage('github.auth.cliMissingToken', { host }));
  }

  return { accessToken: token };
}

/** Inspect the CLI's current identity without returning or adopting its token. */
export async function inspectGithubCliLogin(githubHost?: string | null, signal?: AbortSignal): Promise<{ username: string; host: string }> {
  const host = normalizeGithubHost(githubHost);
  await runGithubCliOneClickLogin(host, signal);
  try {
    const { stdout } = await runGhCommand(['api', 'user', '--hostname', host], GITHUB_CLI_TOKEN_TIMEOUT_MS, signal);
    const user = JSON.parse(stdout) as { login?: unknown; id?: unknown };
    if (typeof user.login !== 'string' || !user.login || !user.id) throw new NativeMessageError('backend.githubCliAuth.identityMissing');
    return { username: user.login, host };
  } catch {
    throwIfAborted(signal);
    throw new Error(nativeMessage('github.auth.cliUnverified', { host }));
  }
}
