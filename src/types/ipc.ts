import type { BranchHeadProblem } from '../shared/ipc/branchRecovery';
import type { GitDiagnostic } from '../shared/git/gitDiagnostic';

export type IpcSuccessResult<T> = {
  success: true;
  data: T;
  error?: never;
};

export type IpcErrorResult = {
  success: false;
  error: string;
  gitError?: GitDiagnostic;
  data?: never;
  code?: 'INVALID_REGEX' | 'RELEASE_PUSHED_UNCONFIRMED';
  headProblem?: BranchHeadProblem;
};

export type IpcResult<T> = IpcSuccessResult<T> | IpcErrorResult;
