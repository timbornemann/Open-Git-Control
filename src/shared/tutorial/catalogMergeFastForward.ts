import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchRow } from './branchLessonHelpers';
import { graphRow, historyViewer } from './historyLessonHelpers';
import { fileControl, fileRow, fileTab } from './fileLessonHelpers';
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
export const TUTORIAL_MERGE_FAST_FORWARD: TutorialChapter = {
  id: 'merge-fast-forward',
  section: 'repo',
  title: lessonText('mergeFastForward', 'mergeFastForwardTitle'),
  description: lessonText('mergeFastForward', 'mergeFastForwardDescription'),
  question: lessonText('mergeFastForward', 'mergeFastForwardQuestion'),
  keywords: tutorialKeywords(lessonText('mergeFastForward', 'mergeFastForwardKeywords')),
  steps: [
    s('overview', lessonText('mergeFastForward', 'overviewTitle'), lessonText('mergeFastForward', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('before', lessonText('mergeFastForward', 'beforeTitle'), lessonText('mergeFastForward', 'beforeDescription'), mergeHead(3), { prepare: seed() }),
    s('source', lessonText('mergeFastForward', 'sourceTitle'), lessonText('mergeFastForward', 'sourceDescription'), graphRow(4), { prepare: seed() }),
    s('more', lessonText('mergeFastForward', 'moreTitle'), lessonText('mergeFastForward', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeFastForward', 'openTitle'), lessonText('mergeFastForward', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('choose-source', lessonText('mergeFastForward', 'chooseSourceTitle'), lessonText('mergeFastForward', 'chooseSourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('direction', lessonText('mergeFastForward', 'directionTitle'), lessonText('mergeFastForward', 'directionDescription'), c('flow'), {
      prepare: seed({ stage: 'menu', selected: true }),
    }),
    s('mode', lessonText('mergeFastForward', 'modeTitle'), lessonText('mergeFastForward', 'modeDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: value(c('mode'), 'ffOnly'),
    }),
    s('restriction', lessonText('mergeFastForward', 'restrictionTitle'), lessonText('mergeFastForward', 'restrictionDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'ffOnly' }),
    }),
    s('review', lessonText('mergeFastForward', 'reviewTitle'), lessonText('mergeFastForward', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'ffOnly' }),
      completion: element(mergeDialog),
    }),
    s('target', lessonText('mergeFastForward', 'targetTitle'), lessonText('mergeFastForward', 'targetDescription'), mergeContext(2), {
      prepare: seed({ stage: 'review', mode: 'ffOnly' }),
    }),
    s('confirm', lessonText('mergeFastForward', 'confirmTitle'), lessonText('mergeFastForward', 'confirmDescription'), mergeConfirm, {
      prepare: seed({ stage: 'review', mode: 'ffOnly' }),
      completion: element(mergeHead(4)),
    }),
    s('advanced', lessonText('mergeFastForward', 'advancedTitle'), lessonText('mergeFastForward', 'advancedDescription'), mergeHead(4), {
      prepare: seed({ stage: 'result', mode: 'ffOnly' }),
    }),
    s(
      'source-kept',
      lessonText('mergeFastForward', 'sourceKeptTitle'),
      lessonText('mergeFastForward', 'sourceKeptDescription'),
      branchRow(mergeSource, false),
      { prepare: seed({ stage: 'result', mode: 'ffOnly' }) },
    ),
    s('open-files', lessonText('mergeFastForward', 'openFilesTitle'), lessonText('mergeFastForward', 'openFilesDescription'), fileControl('open-files'), {
      prepare: seed({ stage: 'result', mode: 'ffOnly' }),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-readme', lessonText('mergeFastForward', 'openReadmeTitle'), lessonText('mergeFastForward', 'openReadmeDescription'), fileRow('README.md'), {
      prepare: seed({ stage: 'result', mode: 'ffOnly', file: 'tree' }),
      completion: element(historyViewer()),
    }),
    s('text-tab', lessonText('mergeFastForward', 'textTabTitle'), lessonText('mergeFastForward', 'textTabDescription'), fileTab('text'), {
      prepare: seed({ stage: 'result', mode: 'ffOnly', file: 'work' }),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('contents', lessonText('mergeFastForward', 'contentsTitle'), lessonText('mergeFastForward', 'contentsDescription'), historyViewer() + ' .cm-content', {
      prepare: seed({ stage: 'result', mode: 'ffOnly', file: 'work' }),
    }),
    s('close-file', lessonText('mergeFastForward', 'closeFileTitle'), lessonText('mergeFastForward', 'closeFileDescription'), fileControl('close-file'), {
      prepare: seed({ stage: 'result', mode: 'ffOnly', file: 'work' }),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('finish', lessonText('mergeFastForward', 'finishTitle'), lessonText('mergeFastForward', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: seed({ stage: 'result', mode: 'ffOnly' }),
    }),
  ],
};
