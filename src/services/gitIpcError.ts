import type { GitDiagnostic } from '@/shared/git/gitDiagnostic';
import type { IpcErrorResult } from '@/types/ipc';

/** Retains the structured IPC diagnostic when a renderer client exposes a throwing API. */
export class GitIpcError extends Error {
  readonly gitError?: GitDiagnostic;

  constructor(failure: IpcErrorResult, fallback = '') {
    super(failure.error || fallback);
    this.gitError = failure.gitError;
  }
}
