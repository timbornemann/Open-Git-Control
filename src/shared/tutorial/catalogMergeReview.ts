import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchRow } from './branchLessonHelpers';
import { graphRow } from './historyLessonHelpers';
import {
  mergeStep as s,
  mergeRecipe as seed,
  mergeControl as c,
  mergeMore,
  mergeOpen,
  mergeSource,
  mergeHead,
  mergeDialog,
  mergeContext,
  mergeCancel,
  element,
  value,
} from './mergeLessonHelpers';
export const TUTORIAL_MERGE_REVIEW: TutorialChapter = {
  id: 'merge-review',
  section: 'repo',
  title: lessonText('mergeReview', 'mergeReviewTitle'),
  description: lessonText('mergeReview', 'mergeReviewDescription'),
  question: lessonText('mergeReview', 'mergeReviewQuestion'),
  keywords: tutorialKeywords(lessonText('mergeReview', 'mergeReviewKeywords')),
  steps: [
    s('overview', lessonText('mergeReview', 'overviewTitle'), lessonText('mergeReview', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('current', lessonText('mergeReview', 'currentTitle'), lessonText('mergeReview', 'currentDescription'), mergeHead(3), { prepare: seed() }),
    s('source', lessonText('mergeReview', 'sourceTitle'), lessonText('mergeReview', 'sourceDescription'), graphRow(4), { prepare: seed() }),
    s('more', lessonText('mergeReview', 'moreTitle'), lessonText('mergeReview', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeReview', 'openTitle'), lessonText('mergeReview', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('inward', lessonText('mergeReview', 'inwardTitle'), lessonText('mergeReview', 'inwardDescription'), c('inward'), { prepare: seed({ stage: 'menu' }) }),
    s('choose-source', lessonText('mergeReview', 'chooseSourceTitle'), lessonText('mergeReview', 'chooseSourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('flow', lessonText('mergeReview', 'flowTitle'), lessonText('mergeReview', 'flowDescription'), c('flow'), {
      prepare: seed({ stage: 'menu', selected: true }),
    }),
    s('default', lessonText('mergeReview', 'defaultTitle'), lessonText('mergeReview', 'defaultDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
    }),
    s('choose-no-ff', lessonText('mergeReview', 'chooseNoFfTitle'), lessonText('mergeReview', 'chooseNoFfDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: value(c('mode'), 'noFf'),
    }),
    s('no-ff', lessonText('mergeReview', 'noFfTitle'), lessonText('mergeReview', 'noFfDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'noFf' }),
    }),
    s('choose-squash', lessonText('mergeReview', 'chooseSquashTitle'), lessonText('mergeReview', 'chooseSquashDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'noFf' }),
      completion: value(c('mode'), 'squash'),
    }),
    s('squash', lessonText('mergeReview', 'squashTitle'), lessonText('mergeReview', 'squashDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'squash' }),
    }),
    s('choose-ff-only', lessonText('mergeReview', 'chooseFfOnlyTitle'), lessonText('mergeReview', 'chooseFfOnlyDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'squash' }),
      completion: value(c('mode'), 'ffOnly'),
    }),
    s('ff-only', lessonText('mergeReview', 'ffOnlyTitle'), lessonText('mergeReview', 'ffOnlyDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'ffOnly' }),
    }),
    s('restore-default', lessonText('mergeReview', 'restoreDefaultTitle'), lessonText('mergeReview', 'restoreDefaultDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'ffOnly' }),
      completion: value(c('mode'), 'default'),
    }),
    s('outward', lessonText('mergeReview', 'outwardTitle'), lessonText('mergeReview', 'outwardDescription'), c('outward'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: element(c('outward') + '[aria-pressed="true"]'),
    }),
    s('outward-explained', lessonText('mergeReview', 'outwardExplainedTitle'), lessonText('mergeReview', 'outwardExplainedDescription'), c('outward'), {
      prepare: seed({ stage: 'menu', outward: true }),
    }),
    s('choose-target', lessonText('mergeReview', 'chooseTargetTitle'), lessonText('mergeReview', 'chooseTargetDescription'), c('source'), {
      prepare: seed({ stage: 'menu', outward: true }),
      completion: value(c('source'), mergeSource),
    }),
    s('outward-flow', lessonText('mergeReview', 'outwardFlowTitle'), lessonText('mergeReview', 'outwardFlowDescription'), c('flow'), {
      prepare: seed({ stage: 'menu', outward: true, selected: true }),
    }),
    s('return-inward', lessonText('mergeReview', 'returnInwardTitle'), lessonText('mergeReview', 'returnInwardDescription'), c('inward'), {
      prepare: seed({ stage: 'menu', outward: true, selected: true }),
      completion: element(c('inward') + '[aria-pressed="true"]'),
    }),
    s('source-again', lessonText('mergeReview', 'sourceAgainTitle'), lessonText('mergeReview', 'sourceAgainDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('review', lessonText('mergeReview', 'reviewTitle'), lessonText('mergeReview', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: element(mergeDialog),
    }),
    s('review-source', lessonText('mergeReview', 'reviewSourceTitle'), lessonText('mergeReview', 'reviewSourceDescription'), mergeContext(1), {
      prepare: seed({ stage: 'review' }),
    }),
    s('review-target', lessonText('mergeReview', 'reviewTargetTitle'), lessonText('mergeReview', 'reviewTargetDescription'), mergeContext(2), {
      prepare: seed({ stage: 'review' }),
    }),
    s('review-mode', lessonText('mergeReview', 'reviewModeTitle'), lessonText('mergeReview', 'reviewModeDescription'), mergeContext(3), {
      prepare: seed({ stage: 'review' }),
    }),
    s('review-impact', lessonText('mergeReview', 'reviewImpactTitle'), lessonText('mergeReview', 'reviewImpactDescription'), mergeDialog + ' .dialog-impact', {
      prepare: seed({ stage: 'review' }),
    }),
    s('cancel', lessonText('mergeReview', 'cancelTitle'), lessonText('mergeReview', 'cancelDescription'), mergeCancel, {
      prepare: seed({ stage: 'review' }),
      completion: { kind: 'absent', selector: mergeDialog },
    }),
    s('unchanged', lessonText('mergeReview', 'unchangedTitle'), lessonText('mergeReview', 'unchangedDescription'), '[data-tutorial="graph"]', {
      prepare: seed(),
    }),
    s('finish', lessonText('mergeReview', 'finishTitle'), lessonText('mergeReview', 'finishDescription'), branchRow('main', true), { prepare: seed() }),
  ],
};
