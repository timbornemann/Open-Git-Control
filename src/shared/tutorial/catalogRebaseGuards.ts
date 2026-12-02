import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { rebaseStep as s, rebaseMenu } from './rebaseLessonHelpers';
import {
  rebaseGuardRecipe as recipe,
  rebaseGuardHead,
  rebaseGuardTarget,
  rebaseGuardId,
  REBASE_GUARD_MESSAGES,
  rebaseGuardFailure,
  rebaseGuardDismiss,
  type RebaseGuardKind,
} from './rebaseGuardLessonHelpers';
import { graphRow, commitPanel } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { tree } from './stagingLessonHelpers';
type Copy = { title: TutorialText; description: TutorialText; question: TutorialText; reason: TutorialText };
const copy: Record<RebaseGuardKind, Copy> = {
  root: {
    title: lessonText('rebaseGuards', 'rootTitle'),
    description: lessonText('rebaseGuards', 'rootDescription'),
    question: lessonText('rebaseGuards', 'rootQuestion'),
    reason: lessonText('rebaseGuards', 'rootReason'),
  },
  'off-head': {
    title: lessonText('rebaseGuards', 'offHeadTitle'),
    description: lessonText('rebaseGuards', 'offHeadDescription'),
    question: lessonText('rebaseGuards', 'offHeadQuestion'),
    reason: lessonText('rebaseGuards', 'offHeadReason'),
  },
  merge: {
    title: lessonText('rebaseGuards', 'mergeTitle'),
    description: lessonText('rebaseGuards', 'mergeDescription'),
    question: lessonText('rebaseGuards', 'mergeQuestion'),
    reason: lessonText('rebaseGuards', 'mergeReason'),
  },
};
function build(kind: RebaseGuardKind): TutorialChapter {
  const head = rebaseGuardHead(kind),
    selected = rebaseGuardTarget(kind);
  const unchanged = { kind: 'all' as const, conditions: [element(mergeHead(head)), tree([], [], [])] };
  return {
    id: rebaseGuardId(kind),
    section: 'repo',
    title: copy[kind].title,
    description: copy[kind].description,
    question: copy[kind].question,
    keywords: tutorialKeywords(lessonText('rebaseGuards', 'keywords')),
    steps: [
      s('scope', copy[kind].title, copy[kind].description, '[data-tutorial="graph"]', { prepare: recipe(kind) }),
      s('guard-head', lessonText('rebaseGuards', 'guardHeadTitle'), lessonText('rebaseGuards', 'guardHeadDescription'), mergeHead(head), {
        prepare: recipe(kind),
      }),
      s('guard-target', lessonText('rebaseGuards', 'guardTargetTitle'), copy[kind].reason, graphRow(selected), {
        prepare: recipe(kind),
      }),
      s('guard-select', lessonText('rebaseGuards', 'guardSelectTitle'), lessonText('rebaseGuards', 'guardSelectDescription'), graphRow(selected), {
        prepare: recipe(kind),
        completion: element(commitPanel(selected)),
      }),
      s(
        'guard-message',
        lessonText('rebaseGuards', 'guardMessageTitle'),
        lessonText('rebaseGuards', 'guardMessageDescription'),
        graphRow(selected) + ' .commit-subject',
        { prepare: recipe(kind, 'selected') },
      ),
      s('guard-menu', lessonText('rebaseGuards', 'guardMenuTitle'), lessonText('rebaseGuards', 'guardMenuDescription'), graphRow(selected), {
        prepare: recipe(kind, 'selected'),
        gesture: 'contextmenu',
        completion: element(rebaseMenu),
      }),
      s('guard-review', lessonText('rebaseGuards', 'guardReviewTitle'), copy[kind].reason, rebaseMenu, {
        prepare: recipe(kind, 'menu'),
      }),
      s('attempt', lessonText('rebaseGuards', 'attemptTitle'), lessonText('rebaseGuards', 'attemptDescription'), rebaseMenu, {
        prepare: recipe(kind, 'menu'),
        completion: { kind: 'all', conditions: [unchanged, { kind: 'feedback', trigger: rebaseMenu, message: REBASE_GUARD_MESSAGES[kind], error: true }] },
      }),
      s('guard-notice', lessonText('rebaseGuards', 'guardNoticeTitle'), copy[kind].reason, rebaseGuardFailure + ' .toast-msg', {
        prepare: recipe(kind, 'rejected'),
      }),
      s('guard-preserved', lessonText('rebaseGuards', 'guardPreservedTitle'), lessonText('rebaseGuards', 'guardPreservedDescription'), mergeHead(head), {
        prepare: recipe(kind, 'rejected'),
      }),
      s(
        'guard-no-editor',
        lessonText('rebaseGuards', 'guardNoEditorTitle'),
        lessonText('rebaseGuards', 'guardNoEditorDescription'),
        '[data-tutorial="graph"]',
        { prepare: recipe(kind, 'rejected') },
      ),
      s('guard-dismiss', lessonText('rebaseGuards', 'guardDismissTitle'), lessonText('rebaseGuards', 'guardDismissDescription'), rebaseGuardDismiss, {
        prepare: recipe(kind, 'rejected'),
        completion: { kind: 'all', conditions: [unchanged, { kind: 'absent', selector: rebaseGuardFailure }] },
      }),
      s('guard-complete', lessonText('rebaseGuards', 'guardCompleteTitle'), lessonText('rebaseGuards', 'guardCompleteDescription'), mergeHead(head), {
        prepare: recipe(kind, 'dismissed'),
      }),
    ],
  };
}
export const TUTORIAL_REBASE_GUARDS = (['root', 'off-head', 'merge'] as const).map(build);
