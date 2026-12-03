import { utilityText } from '../utilityMessages';
import { APP_LANGUAGES, DEFAULT_LANGUAGE, type AppLanguage } from '../languages';
import { REPO_UNAVAILABLE_ERROR_PREFIX } from './repoUnavailable';

export { isRepoUnavailableError, REPO_UNAVAILABLE_ERROR_PATTERNS, REPO_UNAVAILABLE_ERROR_PREFIX, type RepoUnavailablePayload } from './repoUnavailable';

export const formatGitOutput = (details: string, language: AppLanguage): string => `${utilityText(language, 'gitFailure.outputLabel')} ${details}`;

// Previously emitted headings must remain readable after a catalog is reworded.
const outputLabels = new Set(['Git Output:', 'Git-Ausgabe:', ...APP_LANGUAGES.map((language) => utilityText(language, 'gitFailure.outputLabel'))]);

/** Read legacy or copied messages, which may have been produced in another language. */
export function extractGitOutput(message: string): string | undefined {
  let outputStart = -1;
  for (const label of outputLabels) {
    // The formatter appends the actual diagnostic after the command, whose paths can contain newlines.
    const index = message.lastIndexOf('\n' + label);
    if (index >= 0) outputStart = Math.max(outputStart, index + 1 + label.length);
    else if (message.startsWith(label)) outputStart = Math.max(outputStart, label.length);
  }
  return outputStart < 0 ? undefined : message.slice(outputStart).trimStart();
}

export const createRepoUnavailableErrorMessage = (details?: string, language: AppLanguage = DEFAULT_LANGUAGE): string => {
  const suffix = details ? `\n${formatGitOutput(details, language)}` : '';
  return `${REPO_UNAVAILABLE_ERROR_PREFIX} ${utilityText(language, 'gitFailure.unavailableDiagnostic')}${suffix}`;
};
