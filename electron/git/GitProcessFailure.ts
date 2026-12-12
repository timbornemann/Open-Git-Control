import { classifyGitDiagnostic, type GitDiagnostic } from '../../src/shared/git/gitDiagnostic';
import { redactGitCredentials } from '../../src/shared/git/redaction';
import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { redactHostingSecrets } from '../hosting/hostingRedaction';

const diagnostics = new WeakMap<Error, GitDiagnostic>();

export class GitBufferLimitError extends Error {}

/** Only metadata recorded at a Git failure source is eligible for IPC. */
export const getGitDiagnostic = (error: unknown): GitDiagnostic | undefined => (error instanceof Error ? diagnostics.get(error) : undefined);

export const redactGitSensitiveText = (value: unknown): string => redactHostingSecrets(redactGitCredentials(redactHostingSecrets(String(value ?? ''))));

export function gitProcessDiagnostic(output: string, exitCode: number | null, kind?: GitDiagnostic['kind']): GitDiagnostic {
  const safeOutput = redactGitSensitiveText(output);
  return { kind: kind ?? classifyGitDiagnostic(safeOutput), exitCode, output: safeOutput };
}

export function withGitDiagnostic<T extends Error>(error: T, diagnostic: GitDiagnostic | GitDiagnostic['kind']): T {
  diagnostics.set(error, typeof diagnostic === 'string' ? { kind: diagnostic, exitCode: null, output: '' } : diagnostic);
  return error;
}

/** Process output is diagnostic data. A fallback can contain command operands and is display-only. */
export function gitExitError(output: string, exitCode: number | null, fallback: string): Error {
  const diagnostic = gitProcessDiagnostic(output, exitCode);
  return withGitDiagnostic(new Error(diagnostic.output || redactGitSensitiveText(fallback)), diagnostic);
}

export function createAbortError(messageKey: string): Error {
  const error = new NativeMessageError(messageKey);
  error.name = 'AbortError';
  return withGitDiagnostic(error, 'cancelled');
}
