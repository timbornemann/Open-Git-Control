import { NativeMessageError } from '../../src/shared/nativeTranslation';
import { MERGE_MODES, type MergeIntoBranchRequest } from '../../src/shared/git/merge';
import type { GitMergeMode } from '../../src/types/git';

export function parseMergeIntoBranchArgs(args: string[]): MergeIntoBranchRequest {
  const [sourceBranch, targetBranch, mode, sourceOid, targetOid] = args;
  if (args.length !== 5 || !MERGE_MODES.includes(mode as GitMergeMode)) throw new NativeMessageError('backend.mergeIntoBranch.invalidMergeRequest');
  if (!sourceBranch || sourceBranch.startsWith('-')) throw new NativeMessageError('backend.gitMergeCommandPolicy.invalidSourceBranch');
  if (!targetBranch || targetBranch.startsWith('-')) throw new NativeMessageError('backend.gitMergeCommandPolicy.invalidTargetBranch');
  if (![sourceOid, targetOid].every((oid) => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(oid)))
    throw new NativeMessageError('backend.gitMergeCommandPolicy.fullBranchCommitIDsRequired');
  return { sourceBranch, targetBranch, mode: mode as GitMergeMode, sourceOid, targetOid };
}
