import { parserFeedback } from './parserFeedback';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import { mergeGuardRecipe as seed, mergeFailure, mergeFailureClose } from './mergeGuardHelpers';
import {
  mergeStep as s,
  mergeControl as c,
  mergeMore,
  mergeOpen,
  mergeSource,
  mergeHead,
  mergeDialog,
  mergeContext,
  mergeConfirm,
  element,
  value,
} from './mergeLessonHelpers';
import { graphRow } from './historyLessonHelpers';
const untouched: TutorialCompletion = {
  kind: 'all',
  conditions: [element(mergeHead(4)), element(graphRow(5)), { kind: 'working-tree', staged: [], unstaged: [], untracked: [] }],
};
export const TUTORIAL_MERGE_GUARD: TutorialChapter = {
  id: 'merge-ff-guard',
  section: 'repo',
  title: lessonText('mergeGuard', 'mergeFfGuardTitle'),
  description: lessonText('mergeGuard', 'mergeFfGuardDescription'),
  question: lessonText('mergeGuard', 'mergeFfGuardQuestion'),
  keywords: tutorialKeywords(lessonText('mergeGuard', 'mergeFfGuardKeywords')),
  steps: [
    s('overview', lessonText('mergeGuard', 'overviewTitle'), lessonText('mergeGuard', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('target', lessonText('mergeGuard', 'targetTitle'), lessonText('mergeGuard', 'targetDescription'), mergeHead(4), { prepare: seed() }),
    s('source-before', lessonText('mergeGuard', 'sourceBeforeTitle'), lessonText('mergeGuard', 'sourceBeforeDescription'), graphRow(5), { prepare: seed() }),
    s('more', lessonText('mergeGuard', 'moreTitle'), lessonText('mergeGuard', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeGuard', 'openTitle'), lessonText('mergeGuard', 'openDescription'), mergeOpen, {
      prepare: seed('more'),
      completion: element(c('source')),
    }),
    s('source', lessonText('mergeGuard', 'sourceTitle'), lessonText('mergeGuard', 'sourceDescription'), c('source'), {
      prepare: seed('menu', false, 'default'),
      completion: value(c('source'), mergeSource),
    }),
    s('mode', lessonText('mergeGuard', 'modeTitle'), lessonText('mergeGuard', 'modeDescription'), c('mode'), {
      prepare: seed('menu', true, 'default'),
      completion: value(c('mode'), 'ffOnly'),
    }),
    s('behavior', lessonText('mergeGuard', 'behaviorTitle'), lessonText('mergeGuard', 'behaviorDescription'), c('behavior'), { prepare: seed('menu', true) }),
    s('review', lessonText('mergeGuard', 'reviewTitle'), lessonText('mergeGuard', 'reviewDescription'), c('review'), {
      prepare: seed('menu', true),
      completion: element(mergeDialog),
    }),
    s('source-review', lessonText('mergeGuard', 'sourceReviewTitle'), lessonText('mergeGuard', 'sourceReviewDescription'), mergeContext(1), {
      prepare: seed('review'),
    }),
    s('target-review', lessonText('mergeGuard', 'targetReviewTitle'), lessonText('mergeGuard', 'targetReviewDescription'), mergeContext(2), {
      prepare: seed('review'),
    }),
    s('mode-review', lessonText('mergeGuard', 'modeReviewTitle'), lessonText('mergeGuard', 'modeReviewDescription'), mergeContext(3), {
      prepare: seed('review'),
    }),
    s('attempt', lessonText('mergeGuard', 'attemptTitle'), lessonText('mergeGuard', 'attemptDescription'), mergeConfirm, {
      prepare: seed('review'),
      completion: {
        kind: 'all',
        conditions: [untouched, { kind: 'feedback', trigger: mergeConfirm, message: parserFeedback.fastForward, error: true }],
      },
    }),
    s('notice', lessonText('mergeGuard', 'noticeTitle'), lessonText('mergeGuard', 'noticeDescription'), mergeFailure + ' .toast-msg', {
      prepare: seed('rejected'),
    }),
    s('preserved-head', lessonText('mergeGuard', 'preservedHeadTitle'), lessonText('mergeGuard', 'preservedHeadDescription'), mergeHead(4), {
      prepare: seed('rejected'),
    }),
    s('preserved-index', lessonText('mergeGuard', 'preservedIndexTitle'), lessonText('mergeGuard', 'preservedIndexDescription'), '[data-tutorial="staging"]', {
      prepare: seed('rejected'),
    }),
    s('dismiss', lessonText('mergeGuard', 'dismissTitle'), lessonText('mergeGuard', 'dismissDescription'), mergeFailureClose, {
      prepare: seed('rejected'),
      completion: { kind: 'all', conditions: [untouched, { kind: 'absent', selector: mergeFailure }] },
    }),
    s('retry-more', lessonText('mergeGuard', 'retryMoreTitle'), lessonText('mergeGuard', 'retryMoreDescription'), mergeMore, {
      prepare: seed('dismissed'),
      completion: element(mergeOpen),
    }),
    s('retry-open', lessonText('mergeGuard', 'retryOpenTitle'), lessonText('mergeGuard', 'retryOpenDescription'), mergeOpen, {
      prepare: seed('retry-more'),
      completion: element(c('source')),
    }),
    s('retry-source', lessonText('mergeGuard', 'retrySourceTitle'), lessonText('mergeGuard', 'retrySourceDescription'), c('source'), {
      prepare: seed('retry-menu'),
      completion: value(c('source'), mergeSource),
    }),
    s('retry-behavior', lessonText('mergeGuard', 'retryBehaviorTitle'), lessonText('mergeGuard', 'retryBehaviorDescription'), c('mode'), {
      prepare: seed('retry-menu', true),
    }),
    s('retry-review', lessonText('mergeGuard', 'retryReviewTitle'), lessonText('mergeGuard', 'retryReviewDescription'), c('review'), {
      prepare: seed('retry-menu', true),
      completion: element(mergeDialog),
    }),
    s('retry-mode', lessonText('mergeGuard', 'retryModeTitle'), lessonText('mergeGuard', 'retryModeDescription'), mergeContext(3), {
      prepare: seed('retry-review'),
    }),
    s('confirm', lessonText('mergeGuard', 'confirmTitle'), lessonText('mergeGuard', 'confirmDescription'), mergeConfirm, {
      prepare: seed('retry-review'),
      completion: element(mergeHead(6)),
    }),
    s('parents', lessonText('mergeGuard', 'parentsTitle'), lessonText('mergeGuard', 'parentsDescription'), mergeHead(6), { prepare: seed('merged') }),
    s('finish', lessonText('mergeGuard', 'finishTitle'), lessonText('mergeGuard', 'finishDescription'), '[data-tutorial="graph"]', { prepare: seed('merged') }),
  ],
};
