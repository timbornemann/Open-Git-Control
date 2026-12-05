import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { practiceCommitHash } from './exampleGitIds';
import { branchStep as s, branchPanel as panel, branchRow as row, branchElement as element, branchValue } from './branchLessonHelpers';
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
} from './branchCleanupHelpers';
const open = { open: 'dialog' as const };
const manualOnly = { ...open, selected: [manual] };
const review = { ...manualOnly, review: true };
const confirmed = { ...review, confirmed: true };
const results = { ...confirmed, result: true };
const selected = (name: string, checked: boolean) => element(checkbox(name) + (checked ? ':checked' : ':not(:checked)'));
export const TUTORIAL_BRANCHES_CLEANUP_UNMERGED: TutorialChapter = {
  id: 'branches-cleanup-unmerged',
  section: 'repo',
  title: lessonText('branchesCleanupUnmerged', 'branchesCleanupUnmergedTitle'),
  description: lessonText('branchesCleanupUnmerged', 'branchesCleanupUnmergedDescription'),
  question: lessonText('branchesCleanupUnmerged', 'branchesCleanupUnmergedQuestion'),
  keywords: tutorialKeywords(lessonText('branchesCleanupUnmerged', 'branchesCleanupUnmergedKeywords')),
  steps: [
    s('overview', lessonText('branchesCleanupUnmerged', 'overviewTitle'), lessonText('branchesCleanupUnmerged', 'overviewDescription'), panel, {
      continue: false,
      prepare: seed(),
    }),
    s('actions', lessonText('branchesCleanupUnmerged', 'actionsTitle'), lessonText('branchesCleanupUnmerged', 'actionsDescription'), trigger, {
      prepare: seed(),
      completion: element(menuItem),
    }),
    s('open', lessonText('branchesCleanupUnmerged', 'openTitle'), lessonText('branchesCleanupUnmerged', 'openDescription'), menuItem, {
      prepare: seed({ open: 'menu' }),
      completion: element(checkbox(manual)),
    }),
    s(
      'manual-reason',
      lessonText('branchesCleanupUnmerged', 'manualReasonTitle'),
      lessonText('branchesCleanupUnmerged', 'manualReasonDescription'),
      candidate(manual),
      { prepare: seed(open) },
    ),
    s(
      'clear-feature',
      lessonText('branchesCleanupUnmerged', 'clearFeatureTitle'),
      lessonText('branchesCleanupUnmerged', 'clearFeatureDescription'),
      checkbox(merged[0]),
      { prepare: seed(open), completion: selected(merged[0], false) },
    ),
    s('clear-fix', lessonText('branchesCleanupUnmerged', 'clearFixTitle'), lessonText('branchesCleanupUnmerged', 'clearFixDescription'), checkbox(merged[1]), {
      prepare: seed({ ...open, selected: [merged[1]] }),
      completion: selected(merged[1], false),
    }),
    s(
      'select-manual',
      lessonText('branchesCleanupUnmerged', 'selectManualTitle'),
      lessonText('branchesCleanupUnmerged', 'selectManualDescription'),
      checkbox(manual),
      { prepare: seed({ ...open, selected: [] }), completion: selected(manual, true) },
    ),
    s('scope', lessonText('branchesCleanupUnmerged', 'scopeTitle'), lessonText('branchesCleanupUnmerged', 'scopeDescription'), '.branch-cleanup-summary', {
      prepare: seed(manualOnly),
    }),
    s('review', lessonText('branchesCleanupUnmerged', 'reviewTitle'), lessonText('branchesCleanupUnmerged', 'reviewDescription'), button('confirm'), {
      prepare: seed(manualOnly),
      completion: element('.branch-cleanup-force-warning'),
    }),
    s(
      'warning',
      lessonText('branchesCleanupUnmerged', 'warningTitle'),
      lessonText('branchesCleanupUnmerged', 'warningDescription'),
      '.branch-cleanup-force-warning',
      { prepare: seed(review) },
    ),
    s('unchecked', lessonText('branchesCleanupUnmerged', 'uncheckedTitle'), lessonText('branchesCleanupUnmerged', 'uncheckedDescription'), button('confirm'), {
      prepare: seed(review),
    }),
    s(
      'acknowledge',
      lessonText('branchesCleanupUnmerged', 'acknowledgeTitle'),
      lessonText('branchesCleanupUnmerged', 'acknowledgeDescription'),
      '.branch-cleanup-force-confirm input',
      { prepare: seed(review), completion: branchValue('.branch-cleanup-force-confirm input', '1') },
    ),
    s('enabled', lessonText('branchesCleanupUnmerged', 'enabledTitle'), lessonText('branchesCleanupUnmerged', 'enabledDescription'), button('secondary'), {
      prepare: seed(confirmed),
    }),
    s('back', lessonText('branchesCleanupUnmerged', 'backTitle'), lessonText('branchesCleanupUnmerged', 'backDescription'), button('secondary'), {
      prepare: seed(confirmed),
      completion: selected(manual, true),
    }),
    s('retained', lessonText('branchesCleanupUnmerged', 'retainedTitle'), lessonText('branchesCleanupUnmerged', 'retainedDescription'), candidate(manual), {
      prepare: seed(manualOnly),
    }),
    s(
      'review-again',
      lessonText('branchesCleanupUnmerged', 'reviewAgainTitle'),
      lessonText('branchesCleanupUnmerged', 'reviewAgainDescription'),
      button('confirm'),
      { prepare: seed(manualOnly), completion: element('.branch-cleanup-force-warning') },
    ),
    s(
      'reset-confirmation',
      lessonText('branchesCleanupUnmerged', 'resetConfirmationTitle'),
      lessonText('branchesCleanupUnmerged', 'resetConfirmationDescription'),
      '.branch-cleanup-force-confirm',
      { prepare: seed(review) },
    ),
    s(
      'acknowledge-again',
      lessonText('branchesCleanupUnmerged', 'acknowledgeAgainTitle'),
      lessonText('branchesCleanupUnmerged', 'acknowledgeAgainDescription'),
      '.branch-cleanup-force-confirm input',
      { prepare: seed(review), completion: branchValue('.branch-cleanup-force-confirm input', '1') },
    ),
    s('delete', lessonText('branchesCleanupUnmerged', 'deleteTitle'), lessonText('branchesCleanupUnmerged', 'deleteDescription'), button('confirm'), {
      prepare: seed(confirmed),
      completion: element('.branch-cleanup-results'),
    }),
    s('result', lessonText('branchesCleanupUnmerged', 'resultTitle'), lessonText('branchesCleanupUnmerged', 'resultDescription'), '.branch-cleanup-results', {
      prepare: seed(results),
    }),
    s('done', lessonText('branchesCleanupUnmerged', 'doneTitle'), lessonText('branchesCleanupUnmerged', 'doneDescription'), button('confirm'), {
      prepare: seed(results),
      completion: { kind: 'absent', selector: dialog },
    }),
    s(
      'history',
      lessonText('branchesCleanupUnmerged', 'historyTitle'),
      lessonText('branchesCleanupUnmerged', 'historyDescription'),
      '.commit-row[data-commit-hash="' + practiceCommitHash(3) + '"]',
      { prepare: remainingSeed([manual]) },
    ),
    s(
      'working-state',
      lessonText('branchesCleanupUnmerged', 'workingStateTitle'),
      lessonText('branchesCleanupUnmerged', 'workingStateDescription'),
      row('main', true),
      { prepare: remainingSeed([manual]) },
    ),
    s('finish', lessonText('branchesCleanupUnmerged', 'finishTitle'), lessonText('branchesCleanupUnmerged', 'finishDescription'), panel, {
      prepare: remainingSeed([manual]),
    }),
  ],
};
