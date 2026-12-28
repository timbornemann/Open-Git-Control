import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { replayStep as s, replayRecipe, replayMenu } from './replayLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer, fileRow, fileTab } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const recipe = (stage: Parameters<typeof replayRecipe>[1] = 'start') => replayRecipe('cherry-pick', stage);
const closed = { kind: 'absent' as const, selector: '.file-viewer' };
export const TUTORIAL_CHERRY_PICK: TutorialChapter = {
  id: 'cherry-pick',
  section: 'repo',
  title: lessonText('cherryPick', 'cherryPickTitle'),
  description: lessonText('cherryPick', 'cherryPickDescription'),
  question: lessonText('cherryPick', 'cherryPickQuestion'),
  keywords: tutorialKeywords(lessonText('cherryPick', 'cherryPickKeywords')),
  steps: [
    s('scope', lessonText('cherryPick', 'scopeTitle'), lessonText('cherryPick', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('destination', lessonText('cherryPick', 'destinationTitle'), lessonText('cherryPick', 'destinationDescription'), mergeHead(1), { prepare: recipe() }),
    s('source-branch', lessonText('cherryPick', 'sourceBranchTitle'), lessonText('cherryPick', 'sourceBranchDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe(),
    }),
    s('select', lessonText('cherryPick', 'selectTitle'), lessonText('cherryPick', 'selectDescription'), graphRow(2), {
      prepare: recipe(),
      completion: element(commitPanel(2)),
    }),
    s('message', lessonText('cherryPick', 'messageTitle'), lessonText('cherryPick', 'messageDescription'), '.commit-details-description', {
      prepare: recipe('source'),
    }),
    s('author', lessonText('cherryPick', 'authorTitle'), lessonText('cherryPick', 'authorDescription'), graphRow(2) + ' .commit-author', {
      prepare: recipe('source'),
    }),
    s('files', lessonText('cherryPick', 'filesTitle'), lessonText('cherryPick', 'filesDescription'), '.commit-details-files', { prepare: recipe('source') }),
    s('open-source', lessonText('cherryPick', 'openSourceTitle'), lessonText('cherryPick', 'openSourceDescription'), commitPanel(2) + ' ' + commitFile(), {
      prepare: recipe('source'),
      completion: element(historyViewer(2)),
    }),
    s('source-tab', lessonText('cherryPick', 'sourceTabTitle'), lessonText('cherryPick', 'sourceTabDescription'), fileTab('diff'), {
      prepare: recipe('source-diff'),
      completion: element(historyViewer(2) + '[data-tab="diff"]'),
    }),
    s('source-diff', lessonText('cherryPick', 'sourceDiffTitle'), lessonText('cherryPick', 'sourceDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('source-diff'),
    }),
    s('close-source', lessonText('cherryPick', 'closeSourceTitle'), lessonText('cherryPick', 'closeSourceDescription'), fileControl('close-file'), {
      prepare: recipe('source-diff'),
      completion: closed,
    }),
    s('menu', lessonText('cherryPick', 'menuTitle'), lessonText('cherryPick', 'menuDescription'), graphRow(2), {
      prepare: recipe('source'),
      gesture: 'contextmenu',
      completion: element(replayMenu('cherry-pick')),
    }),
    s('purpose', lessonText('cherryPick', 'purposeTitle'), lessonText('cherryPick', 'purposeDescription'), replayMenu('cherry-pick'), {
      prepare: recipe('menu'),
    }),
    s('execution', lessonText('cherryPick', 'executionTitle'), lessonText('cherryPick', 'executionDescription'), replayMenu('cherry-pick'), {
      prepare: recipe('menu'),
    }),
    s('apply', lessonText('cherryPick', 'applyTitle'), lessonText('cherryPick', 'applyDescription'), replayMenu('cherry-pick'), {
      prepare: recipe('menu'),
      completion: element(mergeHead(5)),
    }),
    s('new-hash', lessonText('cherryPick', 'newHashTitle'), lessonText('cherryPick', 'newHashDescription'), graphRow(5) + ' .commit-hash', {
      prepare: recipe('result'),
    }),
    s('parent', lessonText('cherryPick', 'parentTitle'), lessonText('cherryPick', 'parentDescription'), mergeHead(5), { prepare: recipe('result') }),
    s('source-remains', lessonText('cherryPick', 'sourceRemainsTitle'), lessonText('cherryPick', 'sourceRemainsDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe('result'),
    }),
    s('select-result', lessonText('cherryPick', 'selectResultTitle'), lessonText('cherryPick', 'selectResultDescription'), graphRow(5), {
      prepare: recipe('result'),
      completion: element(commitPanel(5)),
    }),
    s('copied-message', lessonText('cherryPick', 'copiedMessageTitle'), lessonText('cherryPick', 'copiedMessageDescription'), '.commit-details-description', {
      prepare: recipe('selected-result'),
    }),
    s('copied-author', lessonText('cherryPick', 'copiedAuthorTitle'), lessonText('cherryPick', 'copiedAuthorDescription'), graphRow(5) + ' .commit-author', {
      prepare: recipe('selected-result'),
    }),
    s('open-result', lessonText('cherryPick', 'openResultTitle'), lessonText('cherryPick', 'openResultDescription'), commitPanel(5) + ' ' + commitFile(), {
      prepare: recipe('selected-result'),
      completion: element(historyViewer(5)),
    }),
    s('result-diff', lessonText('cherryPick', 'resultDiffTitle'), lessonText('cherryPick', 'resultDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('result-diff'),
    }),
    s('close-result', lessonText('cherryPick', 'closeResultTitle'), lessonText('cherryPick', 'closeResultDescription'), fileControl('close-inspector'), {
      prepare: recipe('result-diff'),
      completion: commitInspectorClosed,
    }),
    s('working-area', lessonText('cherryPick', 'workingAreaTitle'), lessonText('cherryPick', 'workingAreaDescription'), '[data-tutorial="open-files"]', {
      prepare: recipe('working'),
    }),
    s('tree', lessonText('cherryPick', 'treeTitle'), lessonText('cherryPick', 'treeDescription'), '[data-tutorial="open-files"]', {
      prepare: recipe('working'),
      completion: element('[data-tutorial="open-files"][aria-pressed="true"]'),
    }),
    s('open-work', lessonText('cherryPick', 'openWorkTitle'), lessonText('cherryPick', 'openWorkDescription'), fileRow('README.md'), {
      prepare: recipe('tree'),
      completion: element(historyViewer()),
    }),
    s('work-text', lessonText('cherryPick', 'workTextTitle'), lessonText('cherryPick', 'workTextDescription'), fileTab('text'), {
      prepare: recipe('work'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('close-work', lessonText('cherryPick', 'closeWorkTitle'), lessonText('cherryPick', 'closeWorkDescription'), fileControl('close-file'), {
      prepare: recipe('work'),
      completion: closed,
    }),
    s('done', lessonText('cherryPick', 'doneTitle'), lessonText('cherryPick', 'doneDescription'), mergeHead(5), { prepare: recipe('result') }),
  ],
};
