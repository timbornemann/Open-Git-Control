import { utilityText } from '../utilityMessages';
import { DEFAULT_LANGUAGE, type AppLanguage } from '../languages';
import { REPO_UNAVAILABLE_ERROR_PREFIX } from './repoUnavailable';

export { isRepoUnavailableError, REPO_UNAVAILABLE_ERROR_PATTERNS, REPO_UNAVAILABLE_ERROR_PREFIX, type RepoUnavailablePayload } from './repoUnavailable';

export const createRepoUnavailableErrorMessage = (details?: string, language: AppLanguage = DEFAULT_LANGUAGE): string => {
  const suffix = details ? `\nGit Output: ${details}` : '';
  return `${REPO_UNAVAILABLE_ERROR_PREFIX} ${utilityText(language, 'gitFailure.unavailableDiagnostic')}${suffix}`;
};
