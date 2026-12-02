import { practiceText } from './practiceText';
import { COMMIT_HASH_RE, normalizeInteractiveRebaseTodo } from '@/shared/git/interactiveRebase';
import type { DemoCommit, DemoRepository } from './demoRepository';
import { resolveDemoCommit } from './demoHistory';
export type DemoRebaseAction = 'pick' | 'reword' | 'edit' | 'squash' | 'fixup' | 'drop';
export type DemoRebaseInstruction = { action: DemoRebaseAction; source: DemoCommit; subject: string };
/** Resolve the complete original range before constructing replacement objects. */
export function inspectDemoRebase(repo: DemoRepository, baseHash: string, todoLines: unknown) {
  if (typeof baseHash !== 'string' || !COMMIT_HASH_RE.test(baseHash.trim())) throw new Error(practiceText('chooseAValidPracticeRebaseBaseHash', repo.language));
  const lines = normalizeInteractiveRebaseTodo(todoLines);
  if (!repo.branch || repo.rebaseState || repo.mergeState || repo.conflicted)
    throw new Error(practiceText('finishThePendingOperationAndCheckOutA', repo.language));
  if (repo.staged.size || repo.modified.size) throw new Error(practiceText('commitOrStashTrackedPracticeChangesBeforeRebasing', repo.language));
  const base = resolveDemoCommit(repo, baseHash.trim()),
    head = repo.commits[0];
  if (!base?.files || !head?.files) throw new Error(practiceText('thePracticeRebaseBaseOrHeadIsMissing', repo.language));
  const range = new Map<string, DemoCommit>();
  let cursor: DemoCommit | undefined = head;
  while (cursor && cursor.hash !== base.hash && !range.has(cursor.hash)) {
    if (!cursor.files || cursor.parent.split(/\s+/).filter(Boolean).length !== 1)
      throw new Error(practiceText('chooseALinearPracticeRebaseRangeWithoutMerge', repo.language));
    range.set(cursor.hash, cursor);
    cursor = resolveDemoCommit(repo, cursor.parent);
    if (range.size > 500) throw new Error(practiceText('thePracticeRebaseRangeIsTooLarge', repo.language));
  }
  if (!cursor || cursor.hash !== base.hash || !range.size) throw new Error(practiceText('chooseAnAncestorBeforeAtLeastOnePractice', repo.language));
  const seen = new Set<string>();
  const instructions: DemoRebaseInstruction[] = lines.map((line) => {
    const [, action, reference, subject = ''] = /^(\S+) (\S+)(?: (.*))?$/.exec(line)!,
      source = resolveDemoCommit(repo, reference);
    if (!source || !range.has(source.hash) || seen.has(source.hash)) throw new Error(practiceText('useEachSelectedPracticeCommitAtMostOnce', repo.language));
    seen.add(source.hash);
    return { action: action as DemoRebaseAction, source, subject };
  });
  return { base, head, instructions };
}
