import type { CatalogTranslateFn } from '@/i18nCore';
import { redactGitCredentials } from '@/shared/git/redaction';
import type { NotificationMessage } from '@/types/notifications';
import { isGitCancellation } from './gitCancellation';
import { classifyGitDiagnostic, type GitDiagnostic, type GitFailureKind } from '@/shared/git/gitDiagnostic';
import { extractGitOutput } from '@/shared/git/errors';

export type { GitFailureKind } from '@/shared/git/gitDiagnostic';

/** Only legacy strings need to be identified as Git errors and separated from the command line. */
function legacyFailureKind(raw: string, explicitGit: boolean): GitFailureKind | null {
  const gitOutput = extractGitOutput(raw);
  const output = gitOutput ?? raw.replace(/^Command failed:\s*[^\r\n]+\r?\n/i, '');
  if (isGitCancellation(output)) return 'cancelled';
  let kind = classifyGitDiagnostic(output);
  if (kind === 'unknown' && /\[REPO_UNAVAILABLE\]|not a git repository|cannot change to.*(?:No such file|does not exist)/i.test(output)) kind = 'repository';
  if (kind === 'protected-branch' || kind === 'git-missing' || kind === 'lfs-missing' || kind === 'remote-branch-missing') return kind;
  if (gitOutput !== undefined || /\bCommand failed:\s*git\b|\bfatal:|\[remote rejected\]|\[rejected\]/i.test(raw)) return kind;
  const looksGit =
    explicitGit || /\[REPO_UNAVAILABLE\]|CONFLICT \(|could not read (?:Username|Password|from remote repository)|Authentication failed for/i.test(raw);
  return looksGit && kind !== 'unknown' ? kind : null;
}

export function describeGitFailure(
  raw: string | GitDiagnostic,
  t: CatalogTranslateFn,
  explicitGit = false,
): { kind: GitFailureKind; explanation: string } | null {
  const kind = typeof raw === 'string' ? legacyFailureKind(raw, explicitGit) : raw.kind;
  return kind && { kind, explanation: t('utils.gitFailure.' + kind) };
}

export function formatGitDiagnostic(diagnostic: GitDiagnostic, t: CatalogTranslateFn, fallback = ''): string {
  const exitCode = diagnostic.exitCode === null ? '' : t('utils.gitFailure.exitCode', { code: diagnostic.exitCode });
  const output = diagnostic.output && `${t('utils.gitFailure.outputLabel')} ${redactGitCredentials(diagnostic.output)}`;
  // A failed launch may have only an OS error message, with neither output nor a numeric exit code.
  return [exitCode, output].filter(Boolean).join('\n') || (diagnostic.kind === 'unknown' ? redactGitCredentials(fallback) : '');
}

export function formatGitFailureMessage(diagnostic: GitDiagnostic, t: CatalogTranslateFn, fallback = ''): string {
  return [t('utils.gitFailure.' + diagnostic.kind), formatGitDiagnostic(diagnostic, t, fallback)].filter(Boolean).join('\n');
}

export function explainGitNotification(message: NotificationMessage, t: CatalogTranslateFn): NotificationMessage {
  const { gitError, gitErrorSummary } = message;
  const retainedDiagnostic = message.errorExplained && (gitError || gitErrorSummary);
  if (message.kind === 'progress' || (!message.isError && message.kind !== 'warning' && !retainedDiagnostic)) return message;
  if (gitError || gitErrorSummary) {
    const explanation = gitError && t('utils.gitFailure.' + gitError.kind);
    return {
      ...message,
      msg: [gitErrorSummary && t(gitErrorSummary.messageKey), explanation].filter(Boolean).join('\n'),
      technicalDetails: gitErrorSummary
        ? redactGitCredentials(gitErrorSummary.details(t))
        : gitError && formatGitDiagnostic(gitError, t, message.technicalDetails ?? message.msg),
      errorExplained: true,
      ...(gitError?.kind === 'cancelled' && !gitErrorSummary ? { isError: false, kind: 'info', autoHideMs: 3000 } : {}),
    };
  }
  if (message.errorExplained) return message;
  const raw = message.technicalDetails || message.msg;
  const failure = describeGitFailure(raw, t, Boolean(message.gitContext));
  if (!failure) return message;
  return {
    ...message,
    msg: message.technicalDetails && message.msg !== raw ? `${message.msg}\n${failure.explanation}` : failure.explanation,
    technicalDetails: redactGitCredentials(raw),
    errorExplained: true,
    ...(failure.kind === 'cancelled' ? { isError: false, kind: 'info', autoHideMs: 3000 } : {}),
  };
}

export const notificationCopyText = (message: { msg: string; detail?: string; technicalDetails?: string }): string =>
  redactGitCredentials([message.msg, message.detail, message.technicalDetails].filter(Boolean).join('\n\n'));
