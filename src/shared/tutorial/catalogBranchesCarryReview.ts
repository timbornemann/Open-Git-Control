import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialStep } from './types';
import { branchStep, branchControl as c, branchRow as row, branchElement as element, branchValue as value } from './branchLessonHelpers';
import {
  branchCarryRecipe as seed,
  carryBranch as branch,
  carryDialog as dialog,
  carryButton as button,
  carryFile as file,
  carryField as field,
  carryName as name,
} from './branchCarryHelpers';
const s: typeof branchStep = (id, title, description, target, extra) => branchStep(id, title, description, target, { inspector: 'staging', ...extra });
const review = { dialog: 'review' as const };
const choice = { dialog: 'choice' as const };
const namedReview = { ...review, reviewedName: name };
const preview = '.branch-change-preview';
const selected = (group: 'staged' | 'unstaged' | 'new') => element(file(group) + '[aria-pressed="true"]');
const closed: TutorialStep['completion'] = { kind: 'absent', selector: dialog };
export const TUTORIAL_BRANCHES_CARRY_REVIEW: TutorialChapter = {
  id: 'branches-carry-review',
  section: 'repo',
  title: lessonText('branchesCarryReview', 'branchesCarryReviewTitle'),
  description: lessonText('branchesCarryReview', 'branchesCarryReviewDescription'),
  question: lessonText('branchesCarryReview', 'branchesCarryReviewQuestion'),
  keywords: tutorialKeywords(lessonText('branchesCarryReview', 'branchesCarryReviewKeywords')),
  steps: [
    s('overview', lessonText('branchesCarryReview', 'overviewTitle'), lessonText('branchesCarryReview', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed(),
    }),
    s('partial', lessonText('branchesCarryReview', 'partialTitle'), lessonText('branchesCarryReview', 'partialDescription'), c('staged-files'), {
      prepare: seed(),
    }),
    s('new', lessonText('branchesCarryReview', 'newTitle'), lessonText('branchesCarryReview', 'newDescription'), c('untracked-files'), { prepare: seed() }),
    s('request', lessonText('branchesCarryReview', 'requestTitle'), lessonText('branchesCarryReview', 'requestDescription'), row(branch), {
      prepare: seed(),
      completion: element('.branch-change-files'),
    }),
    s(
      'direction',
      lessonText('branchesCarryReview', 'directionTitle'),
      lessonText('branchesCarryReview', 'directionDescription'),
      '.branch-change > p:first-of-type',
      { prepare: seed(review) },
    ),
    s('groups', lessonText('branchesCarryReview', 'groupsTitle'), lessonText('branchesCarryReview', 'groupsDescription'), '.branch-change-files', {
      prepare: seed(review),
    }),
    s(
      'preview-staged',
      lessonText('branchesCarryReview', 'previewStagedTitle'),
      lessonText('branchesCarryReview', 'previewStagedDescription'),
      file('staged'),
      { prepare: seed(review), completion: selected('staged') },
    ),
    s('staged-diff', lessonText('branchesCarryReview', 'stagedDiffTitle'), lessonText('branchesCarryReview', 'stagedDiffDescription'), preview, {
      prepare: seed({ ...review, preview: 'staged' }),
    }),
    s(
      'preview-unstaged',
      lessonText('branchesCarryReview', 'previewUnstagedTitle'),
      lessonText('branchesCarryReview', 'previewUnstagedDescription'),
      file('unstaged'),
      { prepare: seed({ ...review, preview: 'staged' }), completion: selected('unstaged') },
    ),
    s('working-diff', lessonText('branchesCarryReview', 'workingDiffTitle'), lessonText('branchesCarryReview', 'workingDiffDescription'), preview, {
      prepare: seed({ ...review, preview: 'unstaged' }),
    }),
    s('preview-new', lessonText('branchesCarryReview', 'previewNewTitle'), lessonText('branchesCarryReview', 'previewNewDescription'), file('new'), {
      prepare: seed({ ...review, preview: 'unstaged' }),
      completion: selected('new'),
    }),
    s('new-content', lessonText('branchesCarryReview', 'newContentTitle'), lessonText('branchesCarryReview', 'newContentDescription'), preview, {
      prepare: seed({ ...review, preview: 'new' }),
    }),
    s('cancel', lessonText('branchesCarryReview', 'cancelTitle'), lessonText('branchesCarryReview', 'cancelDescription'), button('cancel'), {
      prepare: seed({ ...review, preview: 'new' }),
      completion: closed,
    }),
    s('retained', lessonText('branchesCarryReview', 'retainedTitle'), lessonText('branchesCarryReview', 'retainedDescription'), row('main', true), {
      prepare: seed(),
    }),
    s('request-again', lessonText('branchesCarryReview', 'requestAgainTitle'), lessonText('branchesCarryReview', 'requestAgainDescription'), row(branch), {
      prepare: seed(),
      completion: element('.branch-change-files'),
    }),
    s('next', lessonText('branchesCarryReview', 'nextTitle'), lessonText('branchesCarryReview', 'nextDescription'), button('confirm'), {
      prepare: seed(review),
      completion: element(field),
    }),
    s('name-purpose', lessonText('branchesCarryReview', 'namePurposeTitle'), lessonText('branchesCarryReview', 'namePurposeDescription'), field, {
      prepare: seed(choice),
    }),
    s('empty-name', lessonText('branchesCarryReview', 'emptyNameTitle'), lessonText('branchesCarryReview', 'emptyNameDescription'), field, {
      prepare: seed(choice),
      completion: value(field, ''),
    }),
    s('disabled', lessonText('branchesCarryReview', 'disabledTitle'), lessonText('branchesCarryReview', 'disabledDescription'), button('confirm'), {
      prepare: seed({ ...choice, name: ['', ''] }),
    }),
    s('name', lessonText('branchesCarryReview', 'nameTitle'), lessonText('branchesCarryReview', 'nameDescription'), field, {
      prepare: seed({ ...choice, name: ['', ''] }),
      completion: { kind: 'value', selector: field, value: name },
    }),
    s('back', lessonText('branchesCarryReview', 'backTitle'), lessonText('branchesCarryReview', 'backDescription'), c('branch-change-review'), {
      prepare: seed({ ...choice, name }),
      completion: element('.branch-change-files'),
    }),
    s('preview-again', lessonText('branchesCarryReview', 'previewAgainTitle'), lessonText('branchesCarryReview', 'previewAgainDescription'), file('staged'), {
      prepare: seed(namedReview),
      completion: selected('staged'),
    }),
    s('refresh', lessonText('branchesCarryReview', 'refreshTitle'), lessonText('branchesCarryReview', 'refreshDescription'), c('branch-change-refresh'), {
      prepare: seed({ ...namedReview, preview: 'staged' }),
      completion: { kind: 'absent', selector: preview },
    }),
    s(
      'fresh-review',
      lessonText('branchesCarryReview', 'freshReviewTitle'),
      lessonText('branchesCarryReview', 'freshReviewDescription'),
      '.branch-change-files',
      { prepare: seed(namedReview) },
    ),
    s('next-again', lessonText('branchesCarryReview', 'nextAgainTitle'), lessonText('branchesCarryReview', 'nextAgainDescription'), button('confirm'), {
      prepare: seed(namedReview),
      completion: element(field),
    }),
    s('name-kept', lessonText('branchesCarryReview', 'nameKeptTitle'), lessonText('branchesCarryReview', 'nameKeptDescription'), field, {
      prepare: seed({ ...choice, name }),
    }),
    s('cancel-choice', lessonText('branchesCarryReview', 'cancelChoiceTitle'), lessonText('branchesCarryReview', 'cancelChoiceDescription'), button('cancel'), {
      prepare: seed({ ...choice, name }),
      completion: closed,
    }),
    s('finish', lessonText('branchesCarryReview', 'finishTitle'), lessonText('branchesCarryReview', 'finishDescription'), c('staging'), { prepare: seed() }),
  ],
};
