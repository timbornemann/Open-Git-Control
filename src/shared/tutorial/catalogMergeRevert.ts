import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { replayStep as s } from './replayLessonHelpers';
import {
  mergeRevertRecipe as recipe,
  mergeRevertMenu,
  mergeRevertDialog as dialog,
  mergeRevertConfirm as confirm,
  mergeRevertCancel as cancel,
} from './mergeRevertLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer, fileRow, fileTab } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const closed = { kind: 'absent' as const, selector: '.file-viewer' };
export const TUTORIAL_MERGE_REVERT: TutorialChapter = {
  id: 'merge-revert',
  section: 'repo',
  title: lessonText('mergeRevert', 'mergeRevertTitle'),
  description: lessonText('mergeRevert', 'mergeRevertDescription'),
  question: lessonText('mergeRevert', 'mergeRevertQuestion'),
  keywords: tutorialKeywords(lessonText('mergeRevert', 'mergeRevertKeywords')),
  steps: [
    s('scope', lessonText('mergeRevert', 'scopeTitle'), lessonText('mergeRevert', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('head', lessonText('mergeRevert', 'headTitle'), lessonText('mergeRevert', 'headDescription'), mergeHead(6), { prepare: recipe() }),
    s('parents', lessonText('mergeRevert', 'parentsTitle'), lessonText('mergeRevert', 'parentsDescription'), graphRow(6), { prepare: recipe() }),
    s('first-parent', lessonText('mergeRevert', 'firstParentTitle'), lessonText('mergeRevert', 'firstParentDescription'), graphRow(4), { prepare: recipe() }),
    s('second-parent', lessonText('mergeRevert', 'secondParentTitle'), lessonText('mergeRevert', 'secondParentDescription'), graphRow(5), {
      prepare: recipe(),
    }),
    s('select', lessonText('mergeRevert', 'selectTitle'), lessonText('mergeRevert', 'selectDescription'), graphRow(6), {
      prepare: recipe(),
      completion: element(commitPanel(6)),
    }),
    s('files', lessonText('mergeRevert', 'filesTitle'), lessonText('mergeRevert', 'filesDescription'), '.commit-details-files', { prepare: recipe('source') }),
    s(
      'open-source',
      lessonText('mergeRevert', 'openSourceTitle'),
      lessonText('mergeRevert', 'openSourceDescription'),
      commitPanel(6) + ' ' + commitFile('LICENSE'),
      { prepare: recipe('source'), completion: element(historyViewer(6, 'LICENSE')) },
    ),
    s('source-tab', lessonText('mergeRevert', 'sourceTabTitle'), lessonText('mergeRevert', 'sourceTabDescription'), fileTab('diff'), {
      prepare: recipe('source-diff'),
      completion: element(historyViewer(6, 'LICENSE') + '[data-tab="diff"]'),
    }),
    s('source-diff', lessonText('mergeRevert', 'sourceDiffTitle'), lessonText('mergeRevert', 'sourceDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('source-diff'),
    }),
    s('close-source', lessonText('mergeRevert', 'closeSourceTitle'), lessonText('mergeRevert', 'closeSourceDescription'), fileControl('close-file'), {
      prepare: recipe('source-diff'),
      completion: closed,
    }),
    s('menu', lessonText('mergeRevert', 'menuTitle'), lessonText('mergeRevert', 'menuDescription'), graphRow(6), {
      prepare: recipe('source'),
      gesture: 'contextmenu',
      completion: element(mergeRevertMenu),
    }),
    s('purpose', lessonText('mergeRevert', 'purposeTitle'), lessonText('mergeRevert', 'purposeDescription'), mergeRevertMenu, { prepare: recipe('menu') }),
    s('open', lessonText('mergeRevert', 'openTitle'), lessonText('mergeRevert', 'openDescription'), mergeRevertMenu, {
      prepare: recipe('menu'),
      completion: element(dialog),
    }),
    s('message', lessonText('mergeRevert', 'messageTitle'), lessonText('mergeRevert', 'messageDescription'), dialog + ' .dialog-message', {
      prepare: recipe('dialog'),
    }),
    s('target', lessonText('mergeRevert', 'targetTitle'), lessonText('mergeRevert', 'targetDescription'), dialog + ' .dialog-context-list dd:nth-of-type(1)', {
      prepare: recipe('dialog'),
    }),
    s(
      'mainline',
      lessonText('mergeRevert', 'mainlineTitle'),
      lessonText('mergeRevert', 'mainlineDescription'),
      dialog + ' .dialog-context-list dd:nth-of-type(2)',
      { prepare: recipe('dialog') },
    ),
    s('impact', lessonText('mergeRevert', 'impactTitle'), lessonText('mergeRevert', 'impactDescription'), dialog + ' .dialog-impact', {
      prepare: recipe('dialog'),
    }),
    s('cancel', lessonText('mergeRevert', 'cancelTitle'), lessonText('mergeRevert', 'cancelDescription'), cancel, {
      prepare: recipe('dialog'),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('kept', lessonText('mergeRevert', 'keptTitle'), lessonText('mergeRevert', 'keptDescription'), mergeHead(6), { prepare: recipe('cancelled') }),
    s('menu-again', lessonText('mergeRevert', 'menuAgainTitle'), lessonText('mergeRevert', 'menuAgainDescription'), graphRow(6), {
      prepare: recipe('cancelled'),
      gesture: 'contextmenu',
      completion: element(mergeRevertMenu),
    }),
    s('open-again', lessonText('mergeRevert', 'openAgainTitle'), lessonText('mergeRevert', 'openAgainDescription'), mergeRevertMenu, {
      prepare: recipe('menu'),
      completion: element(dialog),
    }),
    s('confirm', lessonText('mergeRevert', 'confirmTitle'), lessonText('mergeRevert', 'confirmDescription'), confirm, {
      prepare: recipe('dialog'),
      completion: { kind: 'all', conditions: [element(mergeHead(7)), { kind: 'absent', selector: dialog }] },
    }),
    s('new-head', lessonText('mergeRevert', 'newHeadTitle'), lessonText('mergeRevert', 'newHeadDescription'), mergeHead(7), { prepare: recipe('result') }),
    s('original', lessonText('mergeRevert', 'originalTitle'), lessonText('mergeRevert', 'originalDescription'), graphRow(6), { prepare: recipe('result') }),
    s('source-remains', lessonText('mergeRevert', 'sourceRemainsTitle'), lessonText('mergeRevert', 'sourceRemainsDescription'), graphRow(5) + ' .commit-refs', {
      prepare: recipe('result'),
    }),
    s('select-result', lessonText('mergeRevert', 'selectResultTitle'), lessonText('mergeRevert', 'selectResultDescription'), graphRow(7), {
      prepare: recipe('result'),
      completion: element(commitPanel(7)),
    }),
    s('description', lessonText('mergeRevert', 'descriptionTitle'), lessonText('mergeRevert', 'descriptionDescription'), '.commit-details-description', {
      prepare: recipe('commit'),
    }),
    s(
      'open-result',
      lessonText('mergeRevert', 'openResultTitle'),
      lessonText('mergeRevert', 'openResultDescription'),
      commitPanel(7) + ' ' + commitFile('LICENSE'),
      { prepare: recipe('commit'), completion: element(historyViewer(7, 'LICENSE')) },
    ),
    s('result-tab', lessonText('mergeRevert', 'resultTabTitle'), lessonText('mergeRevert', 'resultTabDescription'), fileTab('diff'), {
      prepare: recipe('result-diff'),
      completion: element(historyViewer(7, 'LICENSE') + '[data-tab="diff"]'),
    }),
    s('result-diff', lessonText('mergeRevert', 'resultDiffTitle'), lessonText('mergeRevert', 'resultDiffDescription'), '.file-viewer-diff', {
      prepare: recipe('result-diff'),
    }),
    s('close-result', lessonText('mergeRevert', 'closeResultTitle'), lessonText('mergeRevert', 'closeResultDescription'), fileControl('close-inspector'), {
      prepare: recipe('result-diff'),
      completion: commitInspectorClosed,
    }),
    s('working-area', lessonText('mergeRevert', 'workingAreaTitle'), lessonText('mergeRevert', 'workingAreaDescription'), fileControl('open-files'), {
      prepare: recipe('working'),
    }),
    s('tree', lessonText('mergeRevert', 'treeTitle'), lessonText('mergeRevert', 'treeDescription'), fileControl('open-files'), {
      prepare: recipe('working'),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-license', lessonText('mergeRevert', 'openLicenseTitle'), lessonText('mergeRevert', 'openLicenseDescription'), fileRow('LICENSE'), {
      prepare: recipe('tree'),
      completion: element(historyViewer('unstaged', 'LICENSE')),
    }),
    s('license-text', lessonText('mergeRevert', 'licenseTextTitle'), lessonText('mergeRevert', 'licenseTextDescription'), fileTab('text'), {
      prepare: recipe('work'),
      completion: element(historyViewer('unstaged', 'LICENSE') + '[data-tab="text"]'),
    }),
    s('close-license', lessonText('mergeRevert', 'closeLicenseTitle'), lessonText('mergeRevert', 'closeLicenseDescription'), fileControl('close-file'), {
      prepare: recipe('work'),
      completion: closed,
    }),
    s('open-readme', lessonText('mergeRevert', 'openReadmeTitle'), lessonText('mergeRevert', 'openReadmeDescription'), fileRow('README.md'), {
      prepare: recipe('tree'),
      completion: element(historyViewer()),
    }),
    s('readme-text', lessonText('mergeRevert', 'readmeTextTitle'), lessonText('mergeRevert', 'readmeTextDescription'), fileTab('text'), {
      prepare: recipe('readme'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('readme', lessonText('mergeRevert', 'readmeTitle'), lessonText('mergeRevert', 'readmeDescription'), historyViewer(), { prepare: recipe('readme') }),
    s('close-readme', lessonText('mergeRevert', 'closeReadmeTitle'), lessonText('mergeRevert', 'closeReadmeDescription'), fileControl('close-file'), {
      prepare: recipe('readme'),
      completion: closed,
    }),
    s('done', lessonText('mergeRevert', 'doneTitle'), lessonText('mergeRevert', 'doneDescription'), mergeHead(7), { prepare: recipe('result') }),
  ],
};
