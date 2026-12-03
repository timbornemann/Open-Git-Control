import { isGitDiagnostic } from './gitDiagnostic';

export type RepoUnavailablePayload = {
  repoPath: string;
  command: string;
  error: string;
};

export const REPO_UNAVAILABLE_ERROR_PREFIX = '[REPO_UNAVAILABLE]';

export const REPO_UNAVAILABLE_ERROR_PATTERNS: readonly RegExp[] = [
  /\[REPO_UNAVAILABLE\]/i,
  /not a git repository/i,
  /no repository path set/i,
  /cannot change to/i,
  /unable to get current working directory/i,
  /\buv_cwd\b/i,
];

export const isRepoUnavailableError = (errorText: unknown): boolean => {
  if (isGitDiagnostic(errorText)) return errorText.kind === 'repository';
  const text = String(errorText || '');
  if (!text.trim()) return false;
  return REPO_UNAVAILABLE_ERROR_PATTERNS.some((pattern) => pattern.test(text));
};
