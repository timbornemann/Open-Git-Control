import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchRow } from './branchLessonHelpers';
import { graphRow } from './historyLessonHelpers';
import {
  mergeStep as s,
  mergeRecipe,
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
const seed = (options: Parameters<typeof mergeRecipe>[0] = {}) => mergeRecipe({ current: mergeSource, ...options });
const outward = (stage: 'menu' | 'review' | 'result', selected = true) =>
  seed({ stage, outward: true, selected, mode: stage === 'menu' ? 'default' : 'ffOnly' });
export const TUTORIAL_MERGE_OUTWARD: TutorialChapter = {
  id: 'merge-outward',
  section: 'repo',
  title: lessonText('mergeOutward', 'mergeOutwardTitle'),
  description: lessonText('mergeOutward', 'mergeOutwardDescription'),
  question: lessonText('mergeOutward', 'mergeOutwardQuestion'),
  keywords: tutorialKeywords(lessonText('mergeOutward', 'mergeOutwardKeywords')),
  steps: [
    s('overview', lessonText('mergeOutward', 'overviewTitle'), lessonText('mergeOutward', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('current', lessonText('mergeOutward', 'currentTitle'), lessonText('mergeOutward', 'currentDescription'), mergeHead(4), { prepare: seed() }),
    s('target', lessonText('mergeOutward', 'targetTitle'), lessonText('mergeOutward', 'targetDescription'), graphRow(3), { prepare: seed() }),
    s('more', lessonText('mergeOutward', 'moreTitle'), lessonText('mergeOutward', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeOutward', 'openTitle'), lessonText('mergeOutward', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('outward', lessonText('mergeOutward', 'outwardTitle'), lessonText('mergeOutward', 'outwardDescription'), c('outward'), {
      prepare: seed({ stage: 'menu' }),
      completion: element(c('outward') + '[aria-pressed="true"]'),
    }),
    s('requirements', lessonText('mergeOutward', 'requirementsTitle'), lessonText('mergeOutward', 'requirementsDescription'), c('outward'), {
      prepare: outward('menu', false),
    }),
    s('choose-target', lessonText('mergeOutward', 'chooseTargetTitle'), lessonText('mergeOutward', 'chooseTargetDescription'), c('source'), {
      prepare: outward('menu', false),
      completion: value(c('source'), 'main'),
    }),
    s('flow', lessonText('mergeOutward', 'flowTitle'), lessonText('mergeOutward', 'flowDescription'), c('flow'), { prepare: outward('menu') }),
    s('mode', lessonText('mergeOutward', 'modeTitle'), lessonText('mergeOutward', 'modeDescription'), c('mode'), {
      prepare: outward('menu'),
      completion: value(c('mode'), 'ffOnly'),
    }),
    s('review', lessonText('mergeOutward', 'reviewTitle'), lessonText('mergeOutward', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', outward: true, selected: true, mode: 'ffOnly' }),
      completion: element(mergeDialog),
    }),
    s('review-source', lessonText('mergeOutward', 'reviewSourceTitle'), lessonText('mergeOutward', 'reviewSourceDescription'), mergeContext(1), {
      prepare: outward('review'),
    }),
    s('review-target', lessonText('mergeOutward', 'reviewTargetTitle'), lessonText('mergeOutward', 'reviewTargetDescription'), mergeContext(2), {
      prepare: outward('review'),
    }),
    s('confirm', lessonText('mergeOutward', 'confirmTitle'), lessonText('mergeOutward', 'confirmDescription'), mergeConfirm, {
      prepare: outward('review'),
      completion: { kind: 'all', conditions: [element(branchRow('main', true)), element(mergeHead(4))] },
    }),
    s('active-target', lessonText('mergeOutward', 'activeTargetTitle'), lessonText('mergeOutward', 'activeTargetDescription'), mergeHead(4), {
      prepare: outward('result'),
    }),
    s('source-kept', lessonText('mergeOutward', 'sourceKeptTitle'), lessonText('mergeOutward', 'sourceKeptDescription'), branchRow(mergeSource, false), {
      prepare: outward('result'),
    }),
    s('finish', lessonText('mergeOutward', 'finishTitle'), lessonText('mergeOutward', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: outward('result'),
    }),
  ],
};
