import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchRow } from './branchLessonHelpers';
import { graphRow, historyViewer } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
import {
  mergeStep as s,
  mergeRecipe as seed,
  mergeControl as c,
  mergeMore,
  mergeOpen,
  mergeSource,
  mergeHead,
  mergeDialog,
  mergeConfirm,
  mergeField as field,
  mergeMessage,
  mergeDescription,
  element,
  value,
} from './mergeLessonHelpers';
const result = (form = 0, file?: 'staged') => seed({ stage: 'result', mode: 'squash', form, file });
export const TUTORIAL_MERGE_SQUASH: TutorialChapter = {
  id: 'merge-squash',
  section: 'repo',
  title: lessonText('mergeSquash', 'mergeSquashTitle'),
  description: lessonText('mergeSquash', 'mergeSquashDescription'),
  question: lessonText('mergeSquash', 'mergeSquashQuestion'),
  keywords: tutorialKeywords(lessonText('mergeSquash', 'mergeSquashKeywords')),
  steps: [
    s('overview', lessonText('mergeSquash', 'overviewTitle'), lessonText('mergeSquash', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('before', lessonText('mergeSquash', 'beforeTitle'), lessonText('mergeSquash', 'beforeDescription'), mergeHead(3), { prepare: seed() }),
    s('more', lessonText('mergeSquash', 'moreTitle'), lessonText('mergeSquash', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeSquash', 'openTitle'), lessonText('mergeSquash', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('source', lessonText('mergeSquash', 'sourceTitle'), lessonText('mergeSquash', 'sourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu' }),
      completion: value(c('source'), mergeSource),
    }),
    s('mode', lessonText('mergeSquash', 'modeTitle'), lessonText('mergeSquash', 'modeDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: value(c('mode'), 'squash'),
    }),
    s('behavior', lessonText('mergeSquash', 'behaviorTitle'), lessonText('mergeSquash', 'behaviorDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'squash' }),
    }),
    s('review', lessonText('mergeSquash', 'reviewTitle'), lessonText('mergeSquash', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'squash' }),
      completion: element(mergeDialog),
    }),
    s('confirm', lessonText('mergeSquash', 'confirmTitle'), lessonText('mergeSquash', 'confirmDescription'), mergeConfirm, {
      prepare: seed({ stage: 'review', mode: 'squash' }),
      completion: element(stagingRow('staged', 'README.md')),
    }),
    s('head-unchanged', lessonText('mergeSquash', 'headUnchangedTitle'), lessonText('mergeSquash', 'headUnchangedDescription'), mergeHead(3), {
      prepare: result(),
    }),
    s('staged', lessonText('mergeSquash', 'stagedTitle'), lessonText('mergeSquash', 'stagedDescription'), '[data-tutorial="staged-files"]', {
      prepare: result(),
    }),
    s('open-diff', lessonText('mergeSquash', 'openDiffTitle'), lessonText('mergeSquash', 'openDiffDescription'), stagingRow('staged', 'README.md'), {
      prepare: result(),
      completion: element(historyViewer('staged')),
    }),
    s(
      'read-diff',
      lessonText('mergeSquash', 'readDiffTitle'),
      lessonText('mergeSquash', 'readDiffDescription'),
      historyViewer('staged') + ' .file-viewer-diff',
      { prepare: result(0, 'staged') },
    ),
    s('close-diff', lessonText('mergeSquash', 'closeDiffTitle'), lessonText('mergeSquash', 'closeDiffDescription'), fileControl('close-file'), {
      prepare: result(0, 'staged'),
      completion: { kind: 'absent', selector: historyViewer('staged') },
    }),
    s('type', lessonText('mergeSquash', 'typeTitle'), lessonText('mergeSquash', 'typeDescription'), field('type'), {
      prepare: result(),
      completion: value(field('type'), 'feat'),
    }),
    s('scope', lessonText('mergeSquash', 'scopeTitle'), lessonText('mergeSquash', 'scopeDescription'), field('prefix'), {
      prepare: result(1),
      completion: value(field('prefix'), 'lernen'),
    }),
    s('message', lessonText('mergeSquash', 'messageTitle'), lessonText('mergeSquash', 'messageDescription'), field('message'), {
      prepare: result(2),
      completion: { kind: 'value', selector: field('message'), value: mergeMessage },
    }),
    s('description', lessonText('mergeSquash', 'descriptionTitle'), lessonText('mergeSquash', 'descriptionDescription'), field('description'), {
      prepare: result(3),
      completion: { kind: 'value', selector: field('description'), value: mergeDescription },
    }),
    s('preview', lessonText('mergeSquash', 'previewTitle'), lessonText('mergeSquash', 'previewDescription'), '.staging-commit-preview', { prepare: result(4) }),
    s('amend', lessonText('mergeSquash', 'amendTitle'), lessonText('mergeSquash', 'amendDescription'), field('amend'), { prepare: result(4) }),
    s('commit', lessonText('mergeSquash', 'commitTitle'), lessonText('mergeSquash', 'commitDescription'), '.staging-commit-btn', {
      prepare: result(4),
      completion: element(mergeHead(5)),
    }),
    s('single-parent', lessonText('mergeSquash', 'singleParentTitle'), lessonText('mergeSquash', 'singleParentDescription'), mergeHead(5), {
      prepare: seed({ stage: 'committed', mode: 'squash' }),
    }),
    s('source-kept', lessonText('mergeSquash', 'sourceKeptTitle'), lessonText('mergeSquash', 'sourceKeptDescription'), graphRow(4), {
      prepare: seed({ stage: 'committed', mode: 'squash' }),
    }),
    s('finish', lessonText('mergeSquash', 'finishTitle'), lessonText('mergeSquash', 'finishDescription'), branchRow('main', true), {
      prepare: seed({ stage: 'committed', mode: 'squash' }),
    }),
  ],
};
