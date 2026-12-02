import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { practiceCommitHash } from './exampleGitIds';
import { branchStep as s, branchPanel as panel, branchRow as row, branchElement as element } from './branchLessonHelpers';
import { branchMenu as menu, branchAction as action, dialogAction } from './branchManageHelpers';
import {
  branchUnmergedRecipe as seed,
  unmergedBranch as name,
  ordinaryDeleteDialog as ordinary,
  forceDeleteDialog as forced,
  deleteConfirm,
  forceConfirm,
} from './branchUnmergedHelpers';
const closed = { kind: 'absent' as const, selector: '[role="dialog"]' };
const fourthCommit = '.commit-row[data-commit-hash="' + practiceCommitHash(4) + '"]';
const thirdCommit = '.commit-row[data-commit-hash="' + practiceCommitHash(3) + '"]';
export const TUTORIAL_BRANCHES_UNMERGED: TutorialChapter = {
  id: 'branches-unmerged',
  section: 'repo',
  title: lessonText('branchesUnmerged', 'branchesUnmergedTitle'),
  description: lessonText('branchesUnmerged', 'branchesUnmergedDescription'),
  question: lessonText('branchesUnmerged', 'branchesUnmergedQuestion'),
  keywords: tutorialKeywords(lessonText('branchesUnmerged', 'branchesUnmergedKeywords')),
  steps: [
    s('overview', lessonText('branchesUnmerged', 'overviewTitle'), lessonText('branchesUnmerged', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('source-reference', lessonText('branchesUnmerged', 'sourceReferenceTitle'), lessonText('branchesUnmerged', 'sourceReferenceDescription'), row(name), {
      prepare: seed(),
    }),
    s('extra-commit', lessonText('branchesUnmerged', 'extraCommitTitle'), lessonText('branchesUnmerged', 'extraCommitDescription'), fourthCommit, {
      prepare: seed(),
    }),
    s('current-main', lessonText('branchesUnmerged', 'currentMainTitle'), lessonText('branchesUnmerged', 'currentMainDescription'), row('main', true), {
      prepare: seed(),
    }),
    s('open-menu', lessonText('branchesUnmerged', 'openMenuTitle'), lessonText('branchesUnmerged', 'openMenuDescription'), row(name), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(menu(name)),
    }),
    s('delete', lessonText('branchesUnmerged', 'deleteTitle'), lessonText('branchesUnmerged', 'deleteDescription'), action('delete'), {
      prepare: seed({ menu: true }),
      completion: element(ordinary),
    }),
    s('review', lessonText('branchesUnmerged', 'reviewTitle'), lessonText('branchesUnmerged', 'reviewDescription'), ordinary + ' .dialog-context-list', {
      prepare: seed({ dialog: 'delete' }),
    }),
    s('try-regular', lessonText('branchesUnmerged', 'tryRegularTitle'), lessonText('branchesUnmerged', 'tryRegularDescription'), deleteConfirm, {
      prepare: seed({ dialog: 'delete' }),
      completion: element(forced),
    }),
    s('not-merged', lessonText('branchesUnmerged', 'notMergedTitle'), lessonText('branchesUnmerged', 'notMergedDescription'), forced + ' .dialog-message', {
      prepare: seed({ dialog: 'force' }),
    }),
    s(
      'force-impact',
      lessonText('branchesUnmerged', 'forceImpactTitle'),
      lessonText('branchesUnmerged', 'forceImpactDescription'),
      forced + ' .dialog-impact',
      { prepare: seed({ dialog: 'force' }) },
    ),
    s(
      'cancel-force',
      lessonText('branchesUnmerged', 'cancelForceTitle'),
      lessonText('branchesUnmerged', 'cancelForceDescription'),
      forced + ' ' + dialogAction('cancel'),
      { prepare: seed({ dialog: 'force' }), completion: { kind: 'all', conditions: [closed, element(row(name))] } },
    ),
    s('kept', lessonText('branchesUnmerged', 'keptTitle'), lessonText('branchesUnmerged', 'keptDescription'), row(name), { prepare: seed() }),
    s('retry-menu', lessonText('branchesUnmerged', 'retryMenuTitle'), lessonText('branchesUnmerged', 'retryMenuDescription'), row(name), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(menu(name)),
    }),
    s('retry-delete', lessonText('branchesUnmerged', 'retryDeleteTitle'), lessonText('branchesUnmerged', 'retryDeleteDescription'), action('delete'), {
      prepare: seed({ menu: true }),
      completion: element(ordinary),
    }),
    s('retry-regular', lessonText('branchesUnmerged', 'retryRegularTitle'), lessonText('branchesUnmerged', 'retryRegularDescription'), deleteConfirm, {
      prepare: seed({ dialog: 'delete' }),
      completion: element(forced),
    }),
    s(
      'review-force',
      lessonText('branchesUnmerged', 'reviewForceTitle'),
      lessonText('branchesUnmerged', 'reviewForceDescription'),
      forced + ' .dialog-context-list',
      { prepare: seed({ dialog: 'force' }) },
    ),
    s('confirm-force', lessonText('branchesUnmerged', 'confirmForceTitle'), lessonText('branchesUnmerged', 'confirmForceDescription'), forceConfirm, {
      prepare: seed({ dialog: 'force' }),
      completion: { kind: 'all', conditions: [closed, { kind: 'absent', selector: row(name) }, element(row('main', true))] },
    }),
    s('removed', lessonText('branchesUnmerged', 'removedTitle'), lessonText('branchesUnmerged', 'removedDescription'), panel, {
      prepare: seed({ deleted: true }),
    }),
    s(
      'reachable-history',
      lessonText('branchesUnmerged', 'reachableHistoryTitle'),
      lessonText('branchesUnmerged', 'reachableHistoryDescription'),
      thirdCommit,
      { prepare: seed({ deleted: true }) },
    ),
    s('working-state', lessonText('branchesUnmerged', 'workingStateTitle'), lessonText('branchesUnmerged', 'workingStateDescription'), row('main', true), {
      prepare: seed({ deleted: true }),
    }),
    s('finish', lessonText('branchesUnmerged', 'finishTitle'), lessonText('branchesUnmerged', 'finishDescription'), panel, {
      prepare: seed({ deleted: true }),
    }),
  ],
};
