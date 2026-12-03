import { extractGitOutput } from './errors';
import { isMissingRemoteBranchDiagnostic, type GitDiagnostic } from './gitDiagnostic';

/** Inspect Git diagnostics only; command operands may contain arbitrary filenames. */
export function isMissingRemoteBranchError(raw: string | GitDiagnostic): boolean {
  if (typeof raw !== 'string') return raw.kind === 'remote-branch-missing';
  const output = extractGitOutput(raw) ?? raw.replace(/^Command failed:\s*[^\r\n]+\r?\n/i, '');
  return isMissingRemoteBranchDiagnostic(output);
}
