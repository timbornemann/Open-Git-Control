import { practiceText } from './practiceText';
import { nativeText } from '@/shared/nativeTranslation';
import type { GitCommandName } from '@/shared/ipc/gitCommands';
import type { IpcResult } from '@/types/ipc';
import type { DemoRepository } from './demoRepository';
import { tutorialText } from '@/shared/tutorial/types';
import { conflictAbortDraftMessage } from '@/shared/tutorial/mergeExamples';
import { getDemoBlob, sameDemoBlob, setDemoBlob, type DemoFiles } from './demoBlob';
import { resolveDemoCommit, demoTreeChanges } from './demoHistory';
import { recordDemoHead } from './demoReflog';
import { refreshDemoFiles } from './demoFiles';
const ok = (data = ''): IpcResult<string> => ({ success: true, data });
const fail = (error: string): IpcResult<string> => ({ success: false, error });
const copyPath = (into: DemoFiles, from: DemoFiles, path: string) => {
  const blob = getDemoBlob(from, path);
  if (blob === undefined) delete into[path];
  else setDemoBlob(into, path, structuredClone(blob));
};
/** Validate the complete rollback before restoring any index or work path. */
export function demoSequencerCommand(repo: DemoRepository, name: GitCommandName, args: readonly string[]): IpcResult<string> {
  const state = repo.mergeState!;
  if (state.operation === 'rebase') return fail(practiceText('useRebaseContinueOrAbortForThePending', repo.language));
  const picked = state.operation === 'cherry-pick';
  const continuing = name === (picked ? 'cherryPickContinue' : 'mergeContinue');
  const aborting = name === (picked ? 'cherryPickAbort' : 'mergeAbort');
  if (args.length || state.mode === 'squash' || (!continuing && !aborting))
    return fail(practiceText('chooseTheMatchingPendingPracticeOperation', repo.language));
  if (continuing) {
    if (state.conflicts.size) return fail(practiceText('resolveAllPracticeConflictFilesBeforeContinuingThe', repo.language));
    if (picked) {
      const source = resolveDemoCommit(repo, state.sourceHash);
      if (!source) return fail(practiceText('theOriginalPracticeCherryPickCommitIsMissing', repo.language));
      if (!demoTreeChanges(repo.headFiles, repo.indexFiles).length) return fail(practiceText('theResolvedCherryPickIsEmptyAbortIt', repo.language));
      repo.saveCommit(source.subject, state.targetHash, source.body || '', source, 'commit (cherry-pick)');
    } else
      repo.saveCommit(
        nativeText(repo.language, 'gitHistoryEntries.mergeBranch', { source: state.source, target: repo.branch || 'HEAD' }),
        state.targetHash + ' ' + state.sourceHash,
      );
    repo.mark(picked ? 'cherry-picked' : 'merged');
    return ok(practiceText('operationComplete', repo.language));
  }
  const resetPaths = new Set(state.conflicts.keys());
  for (const path of new Set([...Object.keys(repo.indexFiles), ...Object.keys(state.originalIndex)]))
    if (!sameDemoBlob(getDemoBlob(repo.indexFiles, path), getDemoBlob(state.originalIndex, path))) resetPaths.add(path);
  for (const path of resetPaths)
    if (!state.conflicts.has(path) && !sameDemoBlob(getDemoBlob(repo.files, path), getDemoBlob(repo.indexFiles, path)))
      return fail(tutorialText(conflictAbortDraftMessage, repo.language));
  for (const path of resetPaths) {
    copyPath(repo.files, state.originalIndex, path);
    copyPath(repo.indexFiles, state.originalIndex, path);
  }
  repo.mergeState = null;
  repo.conflicted = false;
  refreshDemoFiles(repo);
  if (picked) recordDemoHead(repo, 'reset: moving to ' + state.targetHash);
  repo.mark('aborted');
  repo.emitChannel('tree', repo.activeRepo);
  return ok();
}
