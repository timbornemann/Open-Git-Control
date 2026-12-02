import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchRow } from './branchLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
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
  mergeConfirm,
  element,
  value,
} from './mergeLessonHelpers';
const result = (options: Parameters<typeof seed>[0] = {}) => seed({ stage: 'result', mode: 'noFf', ...options });
export const TUTORIAL_MERGE_COMMIT: TutorialChapter = {
  id: 'merge-commit',
  section: 'repo',
  title: lessonText('mergeCommit', 'mergeCommitTitle'),
  description: lessonText('mergeCommit', 'mergeCommitDescription'),
  question: lessonText('mergeCommit', 'mergeCommitQuestion'),
  keywords: tutorialKeywords(lessonText('mergeCommit', 'mergeCommitKeywords')),
  steps: [
    s('overview', lessonText('mergeCommit', 'overviewTitle'), lessonText('mergeCommit', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('before', lessonText('mergeCommit', 'beforeTitle'), lessonText('mergeCommit', 'beforeDescription'), mergeHead(3), { prepare: seed() }),
    s('more', lessonText('mergeCommit', 'moreTitle'), lessonText('mergeCommit', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeCommit', 'openTitle'), lessonText('mergeCommit', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('source', lessonText('mergeCommit', 'sourceTitle'), lessonText('mergeCommit', 'sourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('mode', lessonText('mergeCommit', 'modeTitle'), lessonText('mergeCommit', 'modeDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: value(c('mode'), 'noFf'),
    }),
    s('behavior', lessonText('mergeCommit', 'behaviorTitle'), lessonText('mergeCommit', 'behaviorDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'noFf' }),
    }),
    s('review', lessonText('mergeCommit', 'reviewTitle'), lessonText('mergeCommit', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'noFf' }),
      completion: element(mergeDialog),
    }),
    s('source-review', lessonText('mergeCommit', 'sourceReviewTitle'), lessonText('mergeCommit', 'sourceReviewDescription'), mergeContext(1), {
      prepare: seed({ stage: 'review', mode: 'noFf' }),
    }),
    s('target-review', lessonText('mergeCommit', 'targetReviewTitle'), lessonText('mergeCommit', 'targetReviewDescription'), mergeContext(2), {
      prepare: seed({ stage: 'review', mode: 'noFf' }),
    }),
    s('mode-review', lessonText('mergeCommit', 'modeReviewTitle'), lessonText('mergeCommit', 'modeReviewDescription'), mergeContext(3), {
      prepare: seed({ stage: 'review', mode: 'noFf' }),
    }),
    s('confirm', lessonText('mergeCommit', 'confirmTitle'), lessonText('mergeCommit', 'confirmDescription'), mergeConfirm, {
      prepare: seed({ stage: 'review', mode: 'noFf' }),
      completion: element(mergeHead(5)),
    }),
    s('new-commit', lessonText('mergeCommit', 'newCommitTitle'), lessonText('mergeCommit', 'newCommitDescription'), mergeHead(5), { prepare: result() }),
    s('parents', lessonText('mergeCommit', 'parentsTitle'), lessonText('mergeCommit', 'parentsDescription'), graphRow(5), { prepare: result() }),
    s('source-kept', lessonText('mergeCommit', 'sourceKeptTitle'), lessonText('mergeCommit', 'sourceKeptDescription'), graphRow(4), { prepare: result() }),
    s('select-commit', lessonText('mergeCommit', 'selectCommitTitle'), lessonText('mergeCommit', 'selectCommitDescription'), graphRow(5), {
      prepare: result(),
      completion: element(commitPanel(5)),
    }),
    s('comparison', lessonText('mergeCommit', 'comparisonTitle'), lessonText('mergeCommit', 'comparisonDescription'), commitPanel(5), {
      prepare: result({ commit: true }),
    }),
    s('open-diff', lessonText('mergeCommit', 'openDiffTitle'), lessonText('mergeCommit', 'openDiffDescription'), commitPanel(5) + ' ' + commitFile(), {
      prepare: result({ commit: true }),
      completion: element(historyViewer(5)),
    }),
    s('read-diff', lessonText('mergeCommit', 'readDiffTitle'), lessonText('mergeCommit', 'readDiffDescription'), historyViewer(5) + ' .file-viewer-diff', {
      prepare: result({ file: 'commit' }),
    }),
    s('close-diff', lessonText('mergeCommit', 'closeDiffTitle'), lessonText('mergeCommit', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result({ file: 'commit' }),
      completion: { kind: 'absent', selector: historyViewer(5) },
    }),
    s('retained', lessonText('mergeCommit', 'retainedTitle'), lessonText('mergeCommit', 'retainedDescription'), branchRow(mergeSource, false), {
      prepare: result(),
    }),
    s('finish', lessonText('mergeCommit', 'finishTitle'), lessonText('mergeCommit', 'finishDescription'), '[data-tutorial="graph"]', { prepare: result() }),
  ],
};
