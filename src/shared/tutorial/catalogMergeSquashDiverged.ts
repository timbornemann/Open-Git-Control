import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { squashDivergedRecipe as seed, squashDivergedMessage, squashDivergedDescription } from './mergeSquashDivergedHelpers';
import {
  mergeStep as s,
  mergeControl as c,
  mergeMore,
  mergeOpen,
  mergeSource,
  mergeHead,
  mergeDialog,
  mergeContext,
  mergeConfirm,
  mergeField as field,
  element,
  value,
} from './mergeLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl, fileRow } from './fileLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
const result = (options: Parameters<typeof seed>[0] = {}) => seed({ stage: 'result', ...options });
const committed = (options: Parameters<typeof seed>[0] = {}) => seed({ stage: 'committed', ...options });
export const TUTORIAL_MERGE_SQUASH_DIVERGED: TutorialChapter = {
  id: 'merge-squash-diverged',
  section: 'repo',
  title: lessonText('mergeSquashDiverged', 'mergeSquashDivergedTitle'),
  description: lessonText('mergeSquashDiverged', 'mergeSquashDivergedDescription'),
  question: lessonText('mergeSquashDiverged', 'mergeSquashDivergedQuestion'),
  keywords: tutorialKeywords(lessonText('mergeSquashDiverged', 'mergeSquashDivergedKeywords')),
  steps: [
    s('overview', lessonText('mergeSquashDiverged', 'overviewTitle'), lessonText('mergeSquashDiverged', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('target', lessonText('mergeSquashDiverged', 'targetTitle'), lessonText('mergeSquashDiverged', 'targetDescription'), mergeHead(4), { prepare: seed() }),
    s('source-before', lessonText('mergeSquashDiverged', 'sourceBeforeTitle'), lessonText('mergeSquashDiverged', 'sourceBeforeDescription'), graphRow(5), {
      prepare: seed(),
    }),
    s('base', lessonText('mergeSquashDiverged', 'baseTitle'), lessonText('mergeSquashDiverged', 'baseDescription'), graphRow(3), { prepare: seed() }),
    s('more', lessonText('mergeSquashDiverged', 'moreTitle'), lessonText('mergeSquashDiverged', 'moreDescription'), mergeMore, {
      prepare: seed(),
      completion: element(mergeOpen),
    }),
    s('open', lessonText('mergeSquashDiverged', 'openTitle'), lessonText('mergeSquashDiverged', 'openDescription'), mergeOpen, {
      prepare: seed({ stage: 'more' }),
      completion: element(c('source')),
    }),
    s('source', lessonText('mergeSquashDiverged', 'sourceTitle'), lessonText('mergeSquashDiverged', 'sourceDescription'), c('source'), {
      prepare: seed({ stage: 'menu', mode: 'default' }),
      completion: value(c('source'), mergeSource),
    }),
    s('mode', lessonText('mergeSquashDiverged', 'modeTitle'), lessonText('mergeSquashDiverged', 'modeDescription'), c('mode'), {
      prepare: seed({ stage: 'menu', selected: true, mode: 'default' }),
      completion: value(c('mode'), 'squash'),
    }),
    s('behavior', lessonText('mergeSquashDiverged', 'behaviorTitle'), lessonText('mergeSquashDiverged', 'behaviorDescription'), c('behavior'), {
      prepare: seed({ stage: 'menu', selected: true }),
    }),
    s('review', lessonText('mergeSquashDiverged', 'reviewTitle'), lessonText('mergeSquashDiverged', 'reviewDescription'), c('review'), {
      prepare: seed({ stage: 'menu', selected: true }),
      completion: element(mergeDialog),
    }),
    s('source-review', lessonText('mergeSquashDiverged', 'sourceReviewTitle'), lessonText('mergeSquashDiverged', 'sourceReviewDescription'), mergeContext(1), {
      prepare: seed({ stage: 'review' }),
    }),
    s('target-review', lessonText('mergeSquashDiverged', 'targetReviewTitle'), lessonText('mergeSquashDiverged', 'targetReviewDescription'), mergeContext(2), {
      prepare: seed({ stage: 'review' }),
    }),
    s('mode-review', lessonText('mergeSquashDiverged', 'modeReviewTitle'), lessonText('mergeSquashDiverged', 'modeReviewDescription'), mergeContext(3), {
      prepare: seed({ stage: 'review' }),
    }),
    s('confirm', lessonText('mergeSquashDiverged', 'confirmTitle'), lessonText('mergeSquashDiverged', 'confirmDescription'), mergeConfirm, {
      prepare: seed({ stage: 'review' }),
      completion: { kind: 'all', conditions: [element(mergeHead(4)), { kind: 'working-tree', staged: ['LICENSE'], unstaged: [], untracked: [] }] },
    }),
    s('head-unchanged', lessonText('mergeSquashDiverged', 'headUnchangedTitle'), lessonText('mergeSquashDiverged', 'headUnchangedDescription'), mergeHead(4), {
      prepare: result(),
    }),
    s('staged', lessonText('mergeSquashDiverged', 'stagedTitle'), lessonText('mergeSquashDiverged', 'stagedDescription'), '[data-tutorial="staged-files"]', {
      prepare: result(),
    }),
    s(
      'open-staged',
      lessonText('mergeSquashDiverged', 'openStagedTitle'),
      lessonText('mergeSquashDiverged', 'openStagedDescription'),
      stagingRow('staged', 'LICENSE'),
      { prepare: result(), completion: element(historyViewer('staged', 'LICENSE')) },
    ),
    s(
      'read-staged',
      lessonText('mergeSquashDiverged', 'readStagedTitle'),
      lessonText('mergeSquashDiverged', 'readStagedDescription'),
      historyViewer('staged', 'LICENSE'),
      { prepare: result({ file: 'staged' }) },
    ),
    s(
      'close-staged',
      lessonText('mergeSquashDiverged', 'closeStagedTitle'),
      lessonText('mergeSquashDiverged', 'closeStagedDescription'),
      fileControl('close-file'),
      { prepare: result({ file: 'staged' }), completion: { kind: 'absent', selector: historyViewer('staged', 'LICENSE') } },
    ),
    s('type', lessonText('mergeSquashDiverged', 'typeTitle'), lessonText('mergeSquashDiverged', 'typeDescription'), field('type'), {
      prepare: result(),
      completion: value(field('type'), 'docs'),
    }),
    s('scope', lessonText('mergeSquashDiverged', 'scopeTitle'), lessonText('mergeSquashDiverged', 'scopeDescription'), field('prefix'), {
      prepare: result({ form: 1 }),
      completion: value(field('prefix'), 'lernen'),
    }),
    s('message', lessonText('mergeSquashDiverged', 'messageTitle'), lessonText('mergeSquashDiverged', 'messageDescription'), field('message'), {
      prepare: result({ form: 2 }),
      completion: { kind: 'value', selector: field('message'), value: squashDivergedMessage },
    }),
    s('description', lessonText('mergeSquashDiverged', 'descriptionTitle'), lessonText('mergeSquashDiverged', 'descriptionDescription'), field('description'), {
      prepare: result({ form: 3 }),
      completion: { kind: 'value', selector: field('description'), value: squashDivergedDescription },
    }),
    s('preview', lessonText('mergeSquashDiverged', 'previewTitle'), lessonText('mergeSquashDiverged', 'previewDescription'), '.staging-commit-preview', {
      prepare: result({ form: 4 }),
    }),
    s('amend', lessonText('mergeSquashDiverged', 'amendTitle'), lessonText('mergeSquashDiverged', 'amendDescription'), field('amend'), {
      prepare: result({ form: 4 }),
    }),
    s('commit', lessonText('mergeSquashDiverged', 'commitTitle'), lessonText('mergeSquashDiverged', 'commitDescription'), '.staging-commit-btn', {
      prepare: result({ form: 4 }),
      completion: element(mergeHead(6)),
    }),
    s('single-parent', lessonText('mergeSquashDiverged', 'singleParentTitle'), lessonText('mergeSquashDiverged', 'singleParentDescription'), mergeHead(6), {
      prepare: committed(),
    }),
    s('source-kept', lessonText('mergeSquashDiverged', 'sourceKeptTitle'), lessonText('mergeSquashDiverged', 'sourceKeptDescription'), graphRow(5), {
      prepare: committed(),
    }),
    s('select-commit', lessonText('mergeSquashDiverged', 'selectCommitTitle'), lessonText('mergeSquashDiverged', 'selectCommitDescription'), graphRow(6), {
      prepare: committed(),
      completion: element(commitPanel(6)),
    }),
    s(
      'open-diff',
      lessonText('mergeSquashDiverged', 'openDiffTitle'),
      lessonText('mergeSquashDiverged', 'openDiffDescription'),
      commitPanel(6) + ' ' + commitFile('LICENSE'),
      { prepare: committed({ commit: true }), completion: element(historyViewer(6, 'LICENSE')) },
    ),
    s('read-diff', lessonText('mergeSquashDiverged', 'readDiffTitle'), lessonText('mergeSquashDiverged', 'readDiffDescription'), historyViewer(6, 'LICENSE'), {
      prepare: committed({ file: 'commit' }),
    }),
    s(
      'close-diff',
      lessonText('mergeSquashDiverged', 'closeDiffTitle'),
      lessonText('mergeSquashDiverged', 'closeDiffDescription'),
      fileControl('close-inspector'),
      {
        prepare: committed({ file: 'commit' }),
        completion: commitInspectorClosed,
      },
    ),
    s('open-files', lessonText('mergeSquashDiverged', 'openFilesTitle'), lessonText('mergeSquashDiverged', 'openFilesDescription'), fileControl('open-files'), {
      prepare: committed(),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-readme', lessonText('mergeSquashDiverged', 'openReadmeTitle'), lessonText('mergeSquashDiverged', 'openReadmeDescription'), fileRow('README.md'), {
      prepare: committed({ file: 'tree', path: 'README.md' }),
      completion: element(historyViewer()),
    }),
    s('contents', lessonText('mergeSquashDiverged', 'contentsTitle'), lessonText('mergeSquashDiverged', 'contentsDescription'), historyViewer(), {
      prepare: committed({ file: 'work', path: 'README.md' }),
    }),
    s('close-file', lessonText('mergeSquashDiverged', 'closeFileTitle'), lessonText('mergeSquashDiverged', 'closeFileDescription'), fileControl('close-file'), {
      prepare: committed({ file: 'work', path: 'README.md' }),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('finish', lessonText('mergeSquashDiverged', 'finishTitle'), lessonText('mergeSquashDiverged', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: committed(),
    }),
  ].flatMap(withTextViewSteps({ 'open-readme': 'README.md' })),
};
