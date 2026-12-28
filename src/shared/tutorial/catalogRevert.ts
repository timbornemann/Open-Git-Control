import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { replayStep as s, replayRecipe, replayMenu } from './replayLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer, fileRow, fileTab } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const recipe = (stage: Parameters<typeof replayRecipe>[1] = 'start') => replayRecipe('revert', stage);
const closed = { kind: 'absent' as const, selector: '.file-viewer' };
export const TUTORIAL_REVERT: TutorialChapter = {
  id: 'revert',
  section: 'repo',
  title: lessonText('revert', 'revertTitle'),
  description: lessonText('revert', 'revertDescription'),
  question: lessonText('revert', 'revertQuestion'),
  keywords: tutorialKeywords(lessonText('revert', 'revertKeywords')),
  steps: [
    s('scope', lessonText('revert', 'scopeTitle'), lessonText('revert', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('head', lessonText('revert', 'headTitle'), lessonText('revert', 'headDescription'), mergeHead(4), { prepare: recipe() }),
    s('history', lessonText('revert', 'historyTitle'), lessonText('revert', 'historyDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('select', lessonText('revert', 'selectTitle'), lessonText('revert', 'selectDescription'), graphRow(4), {
      prepare: recipe(),
      completion: element(commitPanel(4)),
    }),
    s('description', lessonText('revert', 'descriptionTitle'), lessonText('revert', 'descriptionDescription'), '.commit-details-description', {
      prepare: recipe('source'),
    }),
    s('files', lessonText('revert', 'filesTitle'), lessonText('revert', 'filesDescription'), '.commit-details-files', { prepare: recipe('source') }),
    s('open-source', lessonText('revert', 'openSourceTitle'), lessonText('revert', 'openSourceDescription'), commitPanel(4) + ' ' + commitFile(), {
      prepare: recipe('source'),
      completion: element(historyViewer(4)),
    }),
    s('source-tab', lessonText('revert', 'sourceTabTitle'), lessonText('revert', 'sourceTabDescription'), fileTab('diff'), {
      prepare: recipe('source-diff'),
      completion: element(historyViewer(4) + '[data-tab="diff"]'),
    }),
    s('source-diff', lessonText('revert', 'sourceDiffTitle'), lessonText('revert', 'sourceDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('source-diff'),
    }),
    s('close-source', lessonText('revert', 'closeSourceTitle'), lessonText('revert', 'closeSourceDescription'), fileControl('close-file'), {
      prepare: recipe('source-diff'),
      completion: closed,
    }),
    s('menu', lessonText('revert', 'menuTitle'), lessonText('revert', 'menuDescription'), graphRow(4), {
      prepare: recipe('source'),
      gesture: 'contextmenu',
      completion: element(replayMenu('revert')),
    }),
    s('purpose', lessonText('revert', 'purposeTitle'), lessonText('revert', 'purposeDescription'), replayMenu('revert'), { prepare: recipe('menu') }),
    s('execution', lessonText('revert', 'executionTitle'), lessonText('revert', 'executionDescription'), replayMenu('revert'), { prepare: recipe('menu') }),
    s('apply', lessonText('revert', 'applyTitle'), lessonText('revert', 'applyDescription'), replayMenu('revert'), {
      prepare: recipe('menu'),
      completion: element(mergeHead(5)),
    }),
    s('new-head', lessonText('revert', 'newHeadTitle'), lessonText('revert', 'newHeadDescription'), mergeHead(5), { prepare: recipe('result') }),
    s('original-remains', lessonText('revert', 'originalRemainsTitle'), lessonText('revert', 'originalRemainsDescription'), graphRow(4), {
      prepare: recipe('result'),
    }),
    s('references', lessonText('revert', 'referencesTitle'), lessonText('revert', 'referencesDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe('result'),
    }),
    s('title', lessonText('revert', 'titleTitle'), lessonText('revert', 'titleDescription'), graphRow(5) + ' .commit-subject', { prepare: recipe('result') }),
    s('select-result', lessonText('revert', 'selectResultTitle'), lessonText('revert', 'selectResultDescription'), graphRow(5), {
      prepare: recipe('result'),
      completion: element(commitPanel(5)),
    }),
    s('message', lessonText('revert', 'messageTitle'), lessonText('revert', 'messageDescription'), '.commit-details-description', {
      prepare: recipe('selected-result'),
    }),
    s('open-result', lessonText('revert', 'openResultTitle'), lessonText('revert', 'openResultDescription'), commitPanel(5) + ' ' + commitFile(), {
      prepare: recipe('selected-result'),
      completion: element(historyViewer(5)),
    }),
    s('result-diff', lessonText('revert', 'resultDiffTitle'), lessonText('revert', 'resultDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('result-diff'),
    }),
    s('close-result', lessonText('revert', 'closeResultTitle'), lessonText('revert', 'closeResultDescription'), fileControl('close-inspector'), {
      prepare: recipe('result-diff'),
      completion: commitInspectorClosed,
    }),
    s('working-area', lessonText('revert', 'workingAreaTitle'), lessonText('revert', 'workingAreaDescription'), '[data-tutorial="open-files"]', {
      prepare: recipe('working'),
    }),
    s('tree', lessonText('revert', 'treeTitle'), lessonText('revert', 'treeDescription'), '[data-tutorial="open-files"]', {
      prepare: recipe('working'),
      completion: element('[data-tutorial="open-files"][aria-pressed="true"]'),
    }),
    s('open-work', lessonText('revert', 'openWorkTitle'), lessonText('revert', 'openWorkDescription'), fileRow('README.md'), {
      prepare: recipe('tree'),
      completion: element(historyViewer()),
    }),
    s('work-text', lessonText('revert', 'workTextTitle'), lessonText('revert', 'workTextDescription'), fileTab('text'), {
      prepare: recipe('work'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('close-work', lessonText('revert', 'closeWorkTitle'), lessonText('revert', 'closeWorkDescription'), fileControl('close-file'), {
      prepare: recipe('work'),
      completion: closed,
    }),
    s('done', lessonText('revert', 'doneTitle'), lessonText('revert', 'doneDescription'), mergeHead(5), { prepare: recipe('result') }),
  ],
};
