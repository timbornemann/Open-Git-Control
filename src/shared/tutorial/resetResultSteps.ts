import { lessonText } from './messages';
import type { TutorialStep, TutorialText } from './types';
import { resetStep as s, resetRecipe as recipe, type ResetMode } from './resetLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, historyViewer, fileRow, fileTab } from './historyLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const indexText: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetResultSteps', 'soft'),
  mixed: lessonText('resetResultSteps', 'mixed'),
  hard: lessonText('resetResultSteps', 'hard'),
};
const workText: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetResultSteps', 'softTheWorkingReadmeStillContainsHelloTeam'),
  mixed: lessonText('resetResultSteps', 'mixedReadmeMdWithHelloTeamAndThe'),
  hard: lessonText('resetResultSteps', 'hardTrackedWorkingFilesNowMatchTheThird'),
};
const closed = { kind: 'absent' as const, selector: '.file-viewer' };
const resultDiffSteps = (mode: ResetMode, source: 'staged' | 'unstaged'): TutorialStep[] => {
  const stage = source === 'staged' ? 'after-staged' : 'after-work';
  return [
    s(
      'open-' + source + '-result',
      source === 'staged'
        ? lessonText('resetResultSteps', 'openSourceResultTitleVariantSourceStaged')
        : lessonText('resetResultSteps', 'openSourceResultTitleVariantOther'),
      lessonText('resetResultSteps', 'openSourceResultDescription'),
      stagingRow(source, 'README.md'),
      { prepare: recipe(mode, 'directory'), completion: element(historyViewer(source)) },
    ),
    s(
      'diff-' + source + '-result',
      lessonText('resetResultSteps', 'diffSourceResultTitle'),
      source === 'staged' ? indexText[mode] : workText[mode],
      '.file-viewer-diff',
      { prepare: recipe(mode, stage) },
    ),
    s(
      'close-' + source + '-result',
      lessonText('resetResultSteps', 'closeSourceResultTitle'),
      lessonText('resetResultSteps', 'closeSourceResultDescription'),
      fileControl('close-file'),
      { prepare: recipe(mode, stage), completion: closed },
    ),
  ];
};
export const resetResultSteps = (mode: ResetMode): TutorialStep[] => [
  s('head-result', lessonText('resetResultSteps', 'headResultTitle'), lessonText('resetResultSteps', 'headResultDescription'), mergeHead(3), {
    prepare: recipe(mode, 'result'),
  }),
  s('old-commit', lessonText('resetResultSteps', 'oldCommitTitle'), lessonText('resetResultSteps', 'oldCommitDescription'), graphRow(4) + ' .commit-refs', {
    prepare: recipe(mode, 'result'),
  }),
  s(
    'close-inspector',
    lessonText('resetResultSteps', 'closeInspectorTitle'),
    lessonText('resetResultSteps', 'closeInspectorDescription'),
    '[data-tutorial="close-inspector"]',
    { prepare: recipe(mode, 'result'), completion: element('[data-tutorial="staging"]') },
  ),
  s(
    'index-result',
    lessonText('resetResultSteps', 'indexResultTitle'),
    indexText[mode],
    mode === 'soft' ? '[data-tutorial="staged-files"]' : '[data-tutorial="staging"]',
    { prepare: recipe(mode, 'directory') },
  ),
  s(
    'work-result',
    lessonText('resetResultSteps', 'workResultTitle'),
    workText[mode],
    mode === 'hard' ? '[data-tutorial="staging"]' : '[data-tutorial="unstaged-files"]',
    { prepare: recipe(mode, 'directory') },
  ),
  s('note', lessonText('resetResultSteps', 'noteTitle'), lessonText('resetResultSteps', 'noteDescription'), stagingRow('untracked', 'notes.txt'), {
    prepare: recipe(mode, 'directory'),
  }),
  ...(mode === 'soft' ? resultDiffSteps(mode, 'staged') : []),
  ...(mode !== 'hard' ? resultDiffSteps(mode, 'unstaged') : []),
  s('tree', lessonText('resetResultSteps', 'treeTitle'), lessonText('resetResultSteps', 'treeDescription'), fileControl('open-files'), {
    prepare: recipe(mode, 'directory'),
    completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
  }),
  s('open-readme', lessonText('resetResultSteps', 'openReadmeTitle'), lessonText('resetResultSteps', 'openReadmeDescription'), fileRow('README.md'), {
    prepare: recipe(mode, 'tree'),
    completion: element(historyViewer()),
  }),
  s('text', lessonText('resetResultSteps', 'textTitle'), lessonText('resetResultSteps', 'textDescription'), fileTab('text'), {
    prepare: recipe(mode, 'text'),
    completion: element(historyViewer() + '[data-tab="text"]'),
  }),
  s('contents', lessonText('resetResultSteps', 'contentsTitle'), workText[mode], historyViewer(), {
    prepare: recipe(mode, 'text'),
  }),
  s('close-file', lessonText('resetResultSteps', 'closeFileTitle'), lessonText('resetResultSteps', 'closeFileDescription'), fileControl('close-file'), {
    prepare: recipe(mode, 'text'),
    completion: closed,
  }),
  s('done', lessonText('resetResultSteps', 'doneTitle'), lessonText('resetResultSteps', 'doneDescription'), mergeHead(3), { prepare: recipe(mode, 'result') }),
];
