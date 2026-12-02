import type { CatalogTranslateFn } from '@/i18nCore';
import { redactGitCredentials } from '@/shared/git/redaction';
import type { NotificationMessage } from '@/types/notifications';
import { isGitCancellation } from './gitCancellation';
import { isMissingRemoteBranchError } from '@/shared/git/pullErrors';
import { PROTECTED_BRANCH_ERROR } from '@/shared/git/branchProtection';
import { extractGitOutput } from '@/shared/git/errors';

export type GitFailureKind =
  | 'git-missing'
  | 'lfs-missing'
  | 'authentication'
  | 'connection'
  | 'conflict'
  | 'identity'
  | 'local-changes'
  | 'diverged'
  | 'fast-forward'
  | 'locked'
  | 'repository'
  | 'configuration'
  | 'remote-branch-missing'
  | 'protected-branch'
  | 'cancelled'
  | 'unknown';

/** Classify diagnostics, never command operands (which can contain arbitrary filenames). */
export function describeGitFailure(raw: string, t: CatalogTranslateFn, explicitGit = false): { kind: GitFailureKind; explanation: string } | null {
  const gitOutput = extractGitOutput(raw);
  const output = gitOutput ?? raw.replace(/^Command failed:\s*[^\r\n]+\r?\n/i, '');
  const result = (kind: GitFailureKind) => ({ kind, explanation: t('utils.gitFailure.' + kind) });
  if (output.startsWith(PROTECTED_BRANCH_ERROR)) return result('protected-branch');
  if (
    /spawn\s+.*\bgit(?:\.exe)?\s+ENOENT|\bgit(?:\.exe)?\b.*(?:command not found|not recognized|nicht .*erkannt)|(?:command not found|not recognized).*\bgit\b|Git is (?:not installed|not available|not executable)|Git executable.*(?:not found|not available)/i.test(
      output,
    )
  )
    return result('git-missing');
  if (
    /git:?\s*['"]?lfs['"]? is not a git command|git-lfs.*(?:not found|not installed|ENOENT)|Git LFS (?:is required|is not installed|is unavailable)/i.test(
      output,
    )
  )
    return result('lfs-missing');
  const looksGit =
    explicitGit ||
    gitOutput !== undefined ||
    isGitCancellation(output) ||
    isMissingRemoteBranchError(output) ||
    /\bCommand failed:\s*git\b|\bfatal:|\[REPO_UNAVAILABLE\]|Git operation was aborted|CONFLICT \(|could not read (?:Username|Password|from remote repository)|Authentication failed for|\[remote rejected\]|\[rejected\]/i.test(
      raw,
    );
  if (!looksGit) return null;
  if (
    /Remote (?:endpoint|account binding|configuration).*changed|Unknown remote\.|Account binding URL no longer matches|no configured push destination|no such remote|No remote configured/i.test(
      output,
    )
  )
    return result('configuration');
  if (isGitCancellation(output)) return result('cancelled');
  if (isMissingRemoteBranchError(output)) return result('remote-branch-missing');
  if (/CONFLICT \(|merge conflict in|unmerged (?:files|paths)|you have unmerged|resolve (?:your|all).*conflicts|merging is not possible because/i.test(output))
    return result('conflict');
  if (/Author identity unknown|unable to auto-detect email|empty ident name|user\.useConfigOnly.*(?:name|email)|no (?:name|email) was given/i.test(output))
    return result('identity');
  if (
    /Authentication failed|could not read (?:Username|Password)|terminal prompts disabled|Permission denied \(publickey|Permission to .+ denied to|You are not allowed to (?:push|download)|Invalid username or (?:password|token)|HTTP Basic: Access denied|could not read from remote repository|repository .*not found|Repository not found|(?:returned error:|HTTP)\s*(?:401|403)\b/i.test(
      output,
    )
  )
    return result('authentication');
  if (
    /Could not resolve (?:host|proxy)|Failed to connect|Connection (?:refused|reset|timed out|closed)|Network is unreachable|SSL certificate problem|certificate (?:verify failed|has expired)|TLS.*(?:failed|error)|HTTP\s*5\d\d|returned error:\s*5\d\d|Internal Server Error|Bad Gateway|Service Unavailable|remote end hung up|RPC failed|Operation timed out/i.test(
      output,
    )
  )
    return result('connection');
  if (
    /would be overwritten|Please commit your changes or stash|cannot pull with rebase.*(?:unstaged|index contains)|untracked working tree files/i.test(output)
  )
    return result('local-changes');
  if (/not possible to fast-forward|cannot fast-forward/i.test(output)) return result('fast-forward');
  if (/non-fast-forward|fetch first|tip of your current branch is behind|divergent branches/i.test(output)) return result('diverged');
  if (/index\.lock|another git process|unable to (?:create|unlink).*\.lock/i.test(output)) return result('locked');
  if (/\[REPO_UNAVAILABLE\]|not a git repository|cannot change to.*(?:No such file|does not exist)/i.test(output)) return result('repository');
  if (gitOutput === undefined && !/\bCommand failed:\s*git\b|\bfatal:|\[remote rejected\]|\[rejected\]/i.test(raw)) return null;
  return result('unknown');
}

export function explainGitNotification(message: NotificationMessage, t: CatalogTranslateFn): NotificationMessage {
  if (message.errorExplained || (!message.isError && message.kind !== 'warning') || message.kind === 'progress') return message;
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
