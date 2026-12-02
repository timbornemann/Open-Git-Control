import { extractGitOutput } from './errors';

/** Inspect Git diagnostics only; command operands may contain arbitrary filenames. */
export function isMissingRemoteBranchError(raw: string): boolean {
  const output = extractGitOutput(raw) ?? raw.replace(/^Command failed:\s*[^\r\n]+\r?\n/i, '');
  return (
    /^\s*fatal:\s+couldn't find remote ref\s+\S+/im.test(output) ||
    /Your configuration specifies to merge with the ref[^\r\n]*\r?\n[^\r\n]*\bbut no such ref was fetched\./i.test(output)
  );
}
