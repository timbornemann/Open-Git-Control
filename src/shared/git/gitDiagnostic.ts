import { PROTECTED_BRANCH_ERROR } from './branchProtection';

const failureKinds = [
  'git-missing',
  'lfs-missing',
  'authentication',
  'workflow-permission',
  'connection',
  'conflict',
  'identity',
  'local-changes',
  'diverged',
  'fast-forward',
  'locked',
  'repository',
  'configuration',
  'remote-branch-missing',
  'protected-branch',
  'cancelled',
  'unknown',
] as const;
export type GitFailureKind = (typeof failureKinds)[number];

/** Serializable process evidence. Output has been redacted before leaving the main process. */
export type GitDiagnostic = {
  kind: GitFailureKind;
  exitCode: number | null;
  output: string;
};

export function isGitDiagnostic(value: unknown): value is GitDiagnostic {
  if (!value || typeof value !== 'object') return false;
  return (
    'kind' in value &&
    failureKinds.some((kind) => kind === value.kind) &&
    'output' in value &&
    typeof value.output === 'string' &&
    'exitCode' in value &&
    (value.exitCode === null || Number.isInteger(value.exitCode))
  );
}

export function isMissingRemoteBranchDiagnostic(output: string): boolean {
  return (
    /^\s*fatal:\s+couldn't find remote ref\s+\S+/im.test(output) ||
    /Your configuration specifies to merge with the ref[^\r\n]*\r?\n[^\r\n]*\bbut no such ref was fetched\./i.test(output)
  );
}

/** A pathspec or a remote server can quote the same words without invalidating the local repository. */
export function isRepositoryUnavailableDiagnostic(output: string): boolean {
  return (
    /^(?:(?:fatal|error):\s*)?not a git repository\b/im.test(output) ||
    /^(?:(?:fatal|error):\s*)?(?:cannot change to [^\r\n]+|unable to get current working directory): (?:No such file or directory|.*does not exist)\b/im.test(
      output,
    )
  );
}

export function isWorkflowPermissionDiagnostic(output: string): boolean {
  return /\brefusing to allow (?:an? )?(?:OAuth App|Personal Access Token|GitHub App) to (?:create or update|create|update|delete) workflow [^\r\n]*?without [`'"]?workflows?[`'"]? (?:scope|permission)\b/i.test(
    output,
  );
}

/** Only pass Git's own output here. Paths and command arguments may look like diagnostics. */
export function classifyGitDiagnostic(output: string): GitFailureKind {
  if (output.startsWith(PROTECTED_BRANCH_ERROR)) return 'protected-branch';
  if (isWorkflowPermissionDiagnostic(output)) return 'workflow-permission';
  if (
    /spawn\s+.*\bgit(?:\.exe)?\s+ENOENT|\bgit(?:\.exe)?\b.*(?:command not found|not recognized|nicht .*erkannt)|(?:command not found|not recognized).*\bgit\b|Git is (?:not installed|not available|not executable)|Git executable.*(?:not found|not available)/i.test(
      output,
    )
  )
    return 'git-missing';
  if (
    /git:?\s*['"]?lfs['"]? is not a git command|git-lfs.*(?:not found|not installed|ENOENT)|Git LFS (?:is required|is not installed|is unavailable)/i.test(
      output,
    )
  )
    return 'lfs-missing';
  if (
    /Remote (?:endpoint|account binding|configuration).*changed|Unknown remote\.|Account binding URL no longer matches|no configured push destination|no such remote|No remote configured/i.test(
      output,
    )
  )
    return 'configuration';
  if (isMissingRemoteBranchDiagnostic(output)) return 'remote-branch-missing';
  if (/CONFLICT \(|merge conflict in|unmerged (?:files|paths)|you have unmerged|resolve (?:your|all).*conflicts|merging is not possible because/i.test(output))
    return 'conflict';
  if (/Author identity unknown|unable to auto-detect email|empty ident name|user\.useConfigOnly.*(?:name|email)|no (?:name|email) was given/i.test(output))
    return 'identity';
  if (
    /Authentication failed|could not read (?:Username|Password)|terminal prompts disabled|Permission denied \(publickey|Permission to .+ denied to|You are not allowed to (?:push|download)|Invalid username or (?:password|token)|HTTP Basic: Access denied|could not read from remote repository|repository .*not found|Repository not found|(?:returned error:|HTTP)\s*(?:401|403)\b/i.test(
      output,
    )
  )
    return 'authentication';
  if (
    /Could not resolve (?:host|proxy)|Failed to connect|Connection (?:refused|reset|timed out|closed)|Network is unreachable|SSL certificate problem|certificate (?:verify failed|has expired)|TLS.*(?:failed|error)|HTTP\s*5\d\d|returned error:\s*5\d\d|Internal Server Error|Bad Gateway|Service Unavailable|remote end hung up|RPC failed|Operation timed out/i.test(
      output,
    )
  )
    return 'connection';
  if (
    /would be overwritten|Please commit your changes or stash|cannot pull with rebase.*(?:unstaged|index contains)|untracked working tree files/i.test(output)
  )
    return 'local-changes';
  if (/not possible to fast-forward|cannot fast-forward/i.test(output)) return 'fast-forward';
  if (/non-fast-forward|fetch first|tip of your current branch is behind|divergent branches/i.test(output)) return 'diverged';
  if (/index\.lock|another git process|unable to (?:create|unlink).*\.lock/i.test(output)) return 'locked';
  if (isRepositoryUnavailableDiagnostic(output)) return 'repository';
  return 'unknown';
}
