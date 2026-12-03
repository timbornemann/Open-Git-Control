import { extractGitOutput } from '../../shared/git/errors';
import type { GitDiagnostic } from '../../shared/git/gitDiagnostic';
import { parsePorcelainPath } from './status';

const CONFLICT_PORCELAIN_CODES = new Set(['UU', 'AA', 'DD', 'AU', 'UA', 'DU', 'UD']);
const MERGE_IN_PROGRESS_PATTERNS: RegExp[] = [
  /\bMERGE_HEAD\b.*\bexists\b/i,
  /you have not concluded your merge/i,
  /you are in the middle of a merge/i,
  /cannot do .* during a merge/i,
];

const CHERRY_PICK_IN_PROGRESS_PATTERNS: RegExp[] = [
  /\bCHERRY_PICK_HEAD\b.*\bexists\b/i,
  /you have not concluded your cherry-pick/i,
  /you are currently cherry-picking/i,
  /cannot do .* during a cherry-pick/i,
  /a cherry-pick is in progress/i,
];

export function parseFirstConflictPathFromPorcelain(statusOutput: string): string | null {
  if (!statusOutput.trim()) return null;
  for (const rawLine of statusOutput.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (line.length < 3) continue;
    const code = `${line[0]}${line[1]}`;
    if (!CONFLICT_PORCELAIN_CODES.has(code)) continue;
    const path = parsePorcelainPath(line);
    if (path) return path;
  }
  return null;
}

export function parseFirstConflictPathFromGitError(errorText: string | GitDiagnostic | null | undefined): string | null {
  if (!errorText) return null;
  if (typeof errorText !== 'string') return errorText.output.match(/Merge conflict in ([^\r\n]+)/i)?.[1].trim() || null;
  const output = extractGitOutput(errorText);
  const pattern = /Merge conflict in\s+([^\r\n]+?)(?:\s*Automatic|\s*Git Output:|$)/im;
  const match = output?.match(pattern) ?? errorText.match(pattern);
  if (!match) return null;
  return match[1].trim().replace(/\s+$/, '');
}

export function isMergeInProgressError(errorText: string | GitDiagnostic | null | undefined): boolean {
  if (!errorText) return false;
  const output = typeof errorText === 'string' ? errorText : errorText.output;
  return MERGE_IN_PROGRESS_PATTERNS.some((pattern) => pattern.test(output));
}

export function isCherryPickInProgressError(errorText: string | GitDiagnostic | null | undefined): boolean {
  if (!errorText) return false;
  const output = typeof errorText === 'string' ? errorText : errorText.output;
  return CHERRY_PICK_IN_PROGRESS_PATTERNS.some((pattern) => pattern.test(output));
}

export function resolveConflictPathAfterGitFailure(
  porcelainData: string | null | undefined,
  errorText: string | GitDiagnostic | null | undefined,
): string | null {
  const fromPorcelain = porcelainData ? parseFirstConflictPathFromPorcelain(porcelainData) : null;
  if (fromPorcelain) return fromPorcelain;
  return parseFirstConflictPathFromGitError(errorText);
}
