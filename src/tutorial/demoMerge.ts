import { FAST_FORWARD_FAILURE } from '@/shared/tutorial/parserFeedback';
import { practiceText } from './practiceText';
import { nativeText } from '@/shared/nativeTranslation';
import type { DemoRepository } from './demoRepository';
import type { GitMergeMode } from '@/types/git';
import type { IpcResult } from '@/types/ipc';
import { MERGE_MODES, mergeModeFlags } from '@/shared/git/merge';
import { resolveDemoCommit } from './demoHistory';
import { reachableDemoCommits } from './demoBranchRefs';
import { prepareDemoCheckoutFiles, demoCheckout } from './demoBranchCommands';
import { refreshDemoFiles } from './demoFiles';
import { demoDirectorySet } from './demoDirectories';
import { mergeDemoTrees } from './demoMergeTrees';
import { beginDemoMergeConflict, prepareDemoConflictIndex } from './demoConflictCommands';
import { recordDemoHead } from './demoReflog';

const ok = (data = ''): IpcResult<string> => ({ success: true, data });
const fail = (error: string): IpcResult<string> => ({ success: false, error });
const failure = (cause: unknown) => fail(cause instanceof Error ? cause.message : String(cause));
const contained = (repo: DemoRepository, tip: string, ancestor: string) => reachableDemoCommits(repo, [tip]).some((commit) => commit.hash === ancestor);

/** Pure practice writes; unsupported merges never fall through to native Git. */
export function demoMerge(repo: DemoRepository, args: readonly string[]): IpcResult<string> {
  try {
    const sourceName = args.at(-1) || '';
    const flags = args.slice(0, -1);
    const mode: GitMergeMode = flags[0] === '--no-ff' ? 'noFf' : flags[0] === '--squash' ? 'squash' : flags[0] === '--ff-only' ? 'ffOnly' : 'default';
    if (!sourceName || sourceName.startsWith('-') || flags.length > 1 || flags.some((flag) => !['--no-ff', '--squash', '--ff-only'].includes(flag)))
      return fail(practiceText('chooseOneSourceAndASupportedPracticeMerge', repo.language));
    const head = resolveDemoCommit(repo),
      source = resolveDemoCommit(repo, sourceName);
    if (!head?.files || !source?.files) return fail(practiceText('theRequestedPracticeRevisionDoesNotExist', repo.language));
    if (repo.rebaseState || repo.conflicted || repo.mergeState)
      return fail(practiceText('finishOrAbortThePendingPracticeOperationBeforeMergingAgain', repo.language));
    if (contained(repo, head.hash, source.hash)) return ok(practiceText('upToDate', repo.language));
    const fastForward = contained(repo, source.hash, head.hash);
    if (!fastForward && mode === 'ffOnly')
      return fail('fatal: ' + practiceText('fatalNotPossibleToFastForwardThePractice', repo.language, { reason: FAST_FORWARD_FAILURE }));
    if ((!fastForward || mode === 'noFf' || mode === 'squash') && repo.staged.size)
      return fail(practiceText('commitOrStashStagedPracticeChangesBeforePreparing', repo.language));
    const tree = fastForward ? { files: source.files, conflicts: new Map() } : mergeDemoTrees(repo, head, source, sourceName);
    const prepared = prepareDemoCheckoutFiles(repo, tree.files);
    if (tree.conflicts.size) {
      beginDemoMergeConflict(repo, tree, sourceName, source.hash, mode);
      prepareDemoConflictIndex(repo, prepared.index);
    }
    repo.files = prepared.files;
    repo.indexFiles = prepared.index;
    repo.directories = demoDirectorySet(Object.keys(repo.files), [...repo.directories]);
    if (tree.conflicts.size) {
      refreshDemoFiles(repo);
      repo.mark('merge-conflict');
      repo.emitChannel('tree', repo.activeRepo);
      return fail(practiceText('automaticMergeFailedResolveThePracticeConflictsAnd', repo.language));
    }
    if (mode === 'squash') {
      refreshDemoFiles(repo);
    } else if (mode === 'noFf' || !fastForward) {
      repo.saveCommit(
        nativeText(repo.language, 'gitHistoryEntries.mergeBranch', { source: sourceName, target: repo.branch || 'HEAD' }),
        head.hash + ' ' + source.hash,
      );
    } else {
      repo.commits = [source, ...repo.commits.filter((commit) => commit.hash !== source.hash)];
      if (repo.branch) repo.branchHeads.set(repo.branch, source.hash);
      repo.headFiles = structuredClone(source.files);
      repo.tracked = new Set(Object.keys(repo.headFiles));
      refreshDemoFiles(repo);
      recordDemoHead(repo, 'merge ' + sourceName + ': Fast-forward');
    }
    repo.mark('merged');
    repo.emitChannel('tree', repo.activeRepo);
    return ok(mode === 'squash' ? practiceText('mergeSquashed', repo.language) : practiceText('mergeComplete', repo.language));
  } catch (cause) {
    return failure(cause);
  }
}

/** Captured local refs are checked before the automatic target checkout. */
export function demoMergeIntoBranch(repo: DemoRepository, args: readonly string[]): IpcResult<string> {
  const [source, target, mode, sourceOid, targetOid] = args;
  if (args.length !== 5 || !MERGE_MODES.includes(mode as GitMergeMode) || ![sourceOid, targetOid].every((oid) => /^[0-9a-f]{40}$/i.test(oid || '')))
    return fail(practiceText('invalidPracticeMergeRequest', repo.language));
  if (source === target || repo.branch !== source || ![source, target].every((name) => repo.branches.includes(name)))
    return fail(practiceText('selectADifferentLocalTargetFromTheActive', repo.language));
  if (repo.branchHeads.get(source) !== sourceOid || repo.branchHeads.get(target) !== targetOid)
    return fail(practiceText('aPracticeBranchChangedOpenTheMergeMenu', repo.language));
  if (repo.rebaseState || repo.conflicted || repo.mergeState || repo.changeCount())
    return fail(practiceText('finishPendingPracticeOperationsAndCommitOrStash', repo.language));
  const checkout = demoCheckout(repo, [target]);
  if (!checkout.success) return checkout;
  return demoMerge(repo, [...mergeModeFlags(mode as GitMergeMode), source]);
}
