import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchStep as s, branchPanel as panel, branchRow as row, branchElement as element } from './branchLessonHelpers';
import {
  branchCleanupRecipe as seed,
  branchCleanupRemainingRecipe as remainingSeed,
  cleanupMerged as merged,
  cleanupManual as manual,
  cleanupTrigger as trigger,
  cleanupMenuItem as menuItem,
  cleanupDialog as dialog,
  cleanupCandidate as candidate,
  cleanupCheckbox as checkbox,
  cleanupDialogAction as button,
  cleanupTarget as target,
} from './branchCleanupHelpers';
const open = { open: 'dialog' as const };
const selected = (name: string, checked: boolean) => element(checkbox(name) + (checked ? ':checked' : ':not(:checked)'));
const closed = { kind: 'absent' as const, selector: dialog };
const result = { ...open, result: true };
export const TUTORIAL_BRANCHES_CLEANUP: TutorialChapter = {
  id: 'branches-cleanup',
  section: 'repo',
  title: lessonText('branchesCleanup', 'branchesCleanupTitle'),
  description: lessonText('branchesCleanup', 'branchesCleanupDescription'),
  question: lessonText('branchesCleanup', 'branchesCleanupQuestion'),
  keywords: tutorialKeywords(lessonText('branchesCleanup', 'branchesCleanupKeywords')),
  steps: [
    s('overview', lessonText('branchesCleanup', 'overviewTitle'), lessonText('branchesCleanup', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('actions', lessonText('branchesCleanup', 'actionsTitle'), lessonText('branchesCleanup', 'actionsDescription'), trigger, {
      prepare: seed(),
      gesture: 'enter',
      completion: element(menuItem),
    }),
    s('menu', lessonText('branchesCleanup', 'menuTitle'), lessonText('branchesCleanup', 'menuDescription'), menuItem, { prepare: seed({ open: 'menu' }) }),
    s('open', lessonText('branchesCleanup', 'openTitle'), lessonText('branchesCleanup', 'openDescription'), menuItem, {
      prepare: seed({ open: 'menu' }),
      completion: element(target),
    }),
    s('repository', lessonText('branchesCleanup', 'repositoryTitle'), lessonText('branchesCleanup', 'repositoryDescription'), '.branch-cleanup-repository', {
      prepare: seed(open),
    }),
    s('comparison', lessonText('branchesCleanup', 'comparisonTitle'), lessonText('branchesCleanup', 'comparisonDescription'), target, { prepare: seed(open) }),
    s('suggestion', lessonText('branchesCleanup', 'suggestionTitle'), lessonText('branchesCleanup', 'suggestionDescription'), candidate(merged[0]), {
      prepare: seed(open),
    }),
    s('defaults', lessonText('branchesCleanup', 'defaultsTitle'), lessonText('branchesCleanup', 'defaultsDescription'), '.branch-cleanup-summary', {
      prepare: seed(open),
    }),
    s('uncheck', lessonText('branchesCleanup', 'uncheckTitle'), lessonText('branchesCleanup', 'uncheckDescription'), checkbox(merged[0]), {
      prepare: seed(open),
      completion: selected(merged[0], false),
    }),
    s('remaining', lessonText('branchesCleanup', 'remainingTitle'), lessonText('branchesCleanup', 'remainingDescription'), '.branch-cleanup-summary', {
      prepare: seed({ ...open, selected: [merged[1]] }),
    }),
    s(
      'select-merged',
      lessonText('branchesCleanup', 'selectMergedTitle'),
      lessonText('branchesCleanup', 'selectMergedDescription'),
      '[data-cleanup-select-merged="local"]',
      { prepare: seed({ ...open, selected: [merged[1]] }), completion: { kind: 'all', conditions: merged.map((name) => selected(name, true)) } },
    ),
    s('kept', lessonText('branchesCleanup', 'keptTitle'), lessonText('branchesCleanup', 'keptDescription'), '.branch-cleanup-kept > summary', {
      prepare: seed(open),
      gesture: 'enter',
      completion: element('.branch-cleanup-kept[open]'),
    }),
    s('current', lessonText('branchesCleanup', 'currentTitle'), lessonText('branchesCleanup', 'currentDescription'), candidate('main'), {
      prepare: seed({ ...open, kept: true }),
    }),
    s('close-kept', lessonText('branchesCleanup', 'closeKeptTitle'), lessonText('branchesCleanup', 'closeKeptDescription'), '.branch-cleanup-kept > summary', {
      prepare: seed({ ...open, kept: true }),
      gesture: 'enter',
      completion: element('.branch-cleanup-kept:not([open])'),
    }),
    s('cancel', lessonText('branchesCleanup', 'cancelTitle'), lessonText('branchesCleanup', 'cancelDescription'), button('cancel'), {
      prepare: seed(open),
      completion: closed,
    }),
    s('retained', lessonText('branchesCleanup', 'retainedTitle'), lessonText('branchesCleanup', 'retainedDescription'), panel, { prepare: seed() }),
    s('reopen-actions', lessonText('branchesCleanup', 'reopenActionsTitle'), lessonText('branchesCleanup', 'reopenActionsDescription'), trigger, {
      prepare: seed(),
      completion: element(menuItem),
    }),
    s('reopen', lessonText('branchesCleanup', 'reopenTitle'), lessonText('branchesCleanup', 'reopenDescription'), menuItem, {
      prepare: seed({ open: 'menu' }),
      completion: element(target),
    }),
    s('clear-feature', lessonText('branchesCleanup', 'clearFeatureTitle'), lessonText('branchesCleanup', 'clearFeatureDescription'), checkbox(merged[0]), {
      prepare: seed(open),
      completion: selected(merged[0], false),
    }),
    s('clear-fix', lessonText('branchesCleanup', 'clearFixTitle'), lessonText('branchesCleanup', 'clearFixDescription'), checkbox(merged[1]), {
      prepare: seed({ ...open, selected: [merged[1]] }),
      completion: selected(merged[1], false),
    }),
    s('empty', lessonText('branchesCleanup', 'emptyTitle'), lessonText('branchesCleanup', 'emptyDescription'), button('confirm'), {
      prepare: seed({ ...open, selected: [] }),
    }),
    s('select-one', lessonText('branchesCleanup', 'selectOneTitle'), lessonText('branchesCleanup', 'selectOneDescription'), checkbox(merged[1]), {
      prepare: seed({ ...open, selected: [] }),
      completion: selected(merged[1], true),
    }),
    s('single', lessonText('branchesCleanup', 'singleTitle'), lessonText('branchesCleanup', 'singleDescription'), '.branch-cleanup-summary', {
      prepare: seed({ ...open, selected: [merged[1]] }),
    }),
    s('refresh', lessonText('branchesCleanup', 'refreshTitle'), lessonText('branchesCleanup', 'refreshDescription'), button('secondary'), {
      prepare: seed({ ...open, selected: [merged[1]] }),
      completion: { kind: 'all', conditions: merged.map((name) => selected(name, true)) },
    }),
    s('review-final', lessonText('branchesCleanup', 'reviewFinalTitle'), lessonText('branchesCleanup', 'reviewFinalDescription'), '.branch-cleanup-summary', {
      prepare: seed(open),
    }),
    s('delete', lessonText('branchesCleanup', 'deleteTitle'), lessonText('branchesCleanup', 'deleteDescription'), button('confirm'), {
      prepare: seed(open),
      completion: element('.branch-cleanup-results'),
    }),
    s('results', lessonText('branchesCleanup', 'resultsTitle'), lessonText('branchesCleanup', 'resultsDescription'), '.branch-cleanup-results', {
      prepare: seed(result),
    }),
    s('done', lessonText('branchesCleanup', 'doneTitle'), lessonText('branchesCleanup', 'doneDescription'), button('confirm'), {
      prepare: seed(result),
      completion: closed,
    }),
    s('remaining-refs', lessonText('branchesCleanup', 'remainingRefsTitle'), lessonText('branchesCleanup', 'remainingRefsDescription'), row(manual), {
      prepare: remainingSeed(merged),
    }),
    s('finish', lessonText('branchesCleanup', 'finishTitle'), lessonText('branchesCleanup', 'finishDescription'), panel, { prepare: remainingSeed(merged) }),
  ],
};
