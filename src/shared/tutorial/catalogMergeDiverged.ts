import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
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
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl, fileRow } from './fileLessonHelpers';
const seed = (options: Parameters<typeof mergeRecipe>[0] = {}) => mergeRecipe({ diverged: true, ...options });
const result = (options: Parameters<typeof mergeRecipe>[0] = {}) => seed({ stage: 'result', ...options });
export const TUTORIAL_MERGE_DIVERGED: TutorialChapter = {
  id: 'merge-diverged',
  section: 'repo',
  title: lessonText('mergeDiverged', 'mergeDivergedTitle'),
  description: lessonText('mergeDiverged', 'mergeDivergedDescription'),
  question: lessonText('mergeDiverged', 'mergeDivergedQuestion'),
  keywords: tutorialKeywords(lessonText('mergeDiverged', 'mergeDivergedKeywords')),
  steps: [
    s('overview', lessonText('mergeDiverged', 'overviewTitle'), lessonText('mergeDiverged', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('target', lessonText('mergeDiverged', 'targetTitle'), lessonText('mergeDiverged', 'targetDescription'), mergeHead(4), { prepare: seed() }),
    s('source-before', lessonText('mergeDiverged', 'sourceBeforeTitle'), lessonText('mergeDiverged', 'sourceBeforeDescription'), graphRow(5), {
      prepare: seed(),
    }),
    s('base', lessonText('mergeDiverged', 'baseTitle'), lessonText('mergeDiverged', 'baseDescription'), graphRow(3), { prepare: seed() }),
    s('more', lessonText('mergeDiverged', 'moreTitle'), lessonText('mergeDiverged', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeDiverged', 'openTitle'), lessonText('mergeDiverged', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('source', lessonText('mergeDiverged', 'sourceTitle'), lessonText('mergeDiverged', 'sourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('mode', lessonText('mergeDiverged', 'modeTitle'), lessonText('mergeDiverged', 'modeDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
    }),
    s('review', lessonText('mergeDiverged', 'reviewTitle'), lessonText('mergeDiverged', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: element(mergeDialog),
    }),
    s('source-review', lessonText('mergeDiverged', 'sourceReviewTitle'), lessonText('mergeDiverged', 'sourceReviewDescription'), mergeContext(1), {
      prepare: seed({ stage: 'review' }),
    }),
    s('target-review', lessonText('mergeDiverged', 'targetReviewTitle'), lessonText('mergeDiverged', 'targetReviewDescription'), mergeContext(2), {
      prepare: seed({ stage: 'review' }),
    }),
    s('mode-review', lessonText('mergeDiverged', 'modeReviewTitle'), lessonText('mergeDiverged', 'modeReviewDescription'), mergeContext(3), {
      prepare: seed({ stage: 'review' }),
    }),
    s('confirm', lessonText('mergeDiverged', 'confirmTitle'), lessonText('mergeDiverged', 'confirmDescription'), mergeConfirm, {
      prepare: seed({ stage: 'review' }),
      completion: element(mergeHead(6)),
    }),
    s('parents', lessonText('mergeDiverged', 'parentsTitle'), lessonText('mergeDiverged', 'parentsDescription'), mergeHead(6), { prepare: result() }),
    s('source-kept', lessonText('mergeDiverged', 'sourceKeptTitle'), lessonText('mergeDiverged', 'sourceKeptDescription'), graphRow(5), { prepare: result() }),
    s('select-commit', lessonText('mergeDiverged', 'selectCommitTitle'), lessonText('mergeDiverged', 'selectCommitDescription'), graphRow(6), {
      prepare: result(),
      completion: element(commitPanel(6)),
    }),
    s('comparison', lessonText('mergeDiverged', 'comparisonTitle'), lessonText('mergeDiverged', 'comparisonDescription'), commitPanel(6), {
      prepare: result({ commit: true }),
    }),
    s(
      'open-diff',
      lessonText('mergeDiverged', 'openDiffTitle'),
      lessonText('mergeDiverged', 'openDiffDescription'),
      commitPanel(6) + ' ' + commitFile('LICENSE'),
      { prepare: result({ commit: true }), completion: element(historyViewer(6, 'LICENSE')) },
    ),
    s('read-diff', lessonText('mergeDiverged', 'readDiffTitle'), lessonText('mergeDiverged', 'readDiffDescription'), historyViewer(6, 'LICENSE'), {
      prepare: result({ file: 'commit' }),
    }),
    s('close-diff', lessonText('mergeDiverged', 'closeDiffTitle'), lessonText('mergeDiverged', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result({ file: 'commit' }),
      completion: { kind: 'absent', selector: historyViewer(6, 'LICENSE') },
    }),
    s('open-tree', lessonText('mergeDiverged', 'openTreeTitle'), lessonText('mergeDiverged', 'openTreeDescription'), fileControl('open-files'), {
      prepare: result(),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-readme', lessonText('mergeDiverged', 'openReadmeTitle'), lessonText('mergeDiverged', 'openReadmeDescription'), fileRow('README.md'), {
      prepare: result({ file: 'tree', path: 'README.md' }),
      completion: element(historyViewer()),
    }),
    s('contents', lessonText('mergeDiverged', 'contentsTitle'), lessonText('mergeDiverged', 'contentsDescription'), historyViewer(), {
      prepare: result({ file: 'work', path: 'README.md' }),
    }),
    s('close-file', lessonText('mergeDiverged', 'closeFileTitle'), lessonText('mergeDiverged', 'closeFileDescription'), fileControl('close-file'), {
      prepare: result({ file: 'work', path: 'README.md' }),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('finish', lessonText('mergeDiverged', 'finishTitle'), lessonText('mergeDiverged', 'finishDescription'), '[data-tutorial="graph"]', { prepare: result() }),
  ].flatMap(withTextViewSteps({ 'open-readme': 'README.md' })),
};
