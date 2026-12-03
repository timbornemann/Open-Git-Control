import { getGitDiagnostic, redactGitSensitiveText, withGitDiagnostic } from '../git/GitProcessFailure';
import type { IpcErrorResult } from '../../src/types/ipc';
import { nativeErrorMessage } from './nativeMessage';

/** Electron can clone this result, including the diagnostic, across an invoke boundary. */
export function gitFailureResult(error: unknown, message = nativeErrorMessage(error)): IpcErrorResult {
  const gitError = getGitDiagnostic(error);
  return { success: false, error: redactGitSensitiveText(message), ...(gitError && { gitError }) };
}

export function errorFromGitFailure(failure: Pick<IpcErrorResult, 'error' | 'gitError'>, ErrorType: new (message: string) => Error = Error): Error {
  const error = new ErrorType(failure.error);
  return failure.gitError ? withGitDiagnostic(error, failure.gitError) : error;
}
