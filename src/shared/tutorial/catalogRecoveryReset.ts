import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { recoveryStep as s, recoveryControl as c, recoveryList, recoveryDetail, recoveryEntry, recoveryNavigation } from './recoveryLessonHelpers';
import { resetRecoveryRecipe as recipe, resetRecoveryMessage } from './recoveryResetLessonHelpers';
import { recoveryPrompt, recoveryConfirm, recoveryCancel } from './recoveryInspectLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, fileRow, fileTab, historyViewer } from './historyLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { fileControl } from './fileLessonHelpers';
export const TUTORIAL_RECOVERY_RESET: TutorialChapter = {
  id: 'recovery-reset',
  section: 'repo',
  title: lessonText('recoveryReset', 'recoveryResetTitle'),
  description: lessonText('recoveryReset', 'recoveryResetDescription'),
  question: lessonText('recoveryReset', 'recoveryResetQuestion'),
  keywords: tutorialKeywords(lessonText('recoveryReset', 'recoveryResetKeywords')),
  steps: [
    s('scope', lessonText('recoveryReset', 'scopeTitle'), lessonText('recoveryReset', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('current', lessonText('recoveryReset', 'currentTitle'), lessonText('recoveryReset', 'currentDescription'), mergeHead(2), { prepare: recipe() }),
    s('find', lessonText('recoveryReset', 'findTitle'), lessonText('recoveryReset', 'findDescription'), recoveryNavigation, {
      prepare: recipe(),
      completion: element(recoveryList(5)),
    }),
    s('choose', lessonText('recoveryReset', 'chooseTitle'), lessonText('recoveryReset', 'chooseDescription'), recoveryEntry(4), {
      prepare: recipe('center'),
      completion: element(recoveryDetail(4)),
    }),
    s('target', lessonText('recoveryReset', 'targetTitle'), lessonText('recoveryReset', 'targetDescription'), '.recovery-center__selection-meta', {
      prepare: recipe('selected'),
    }),
    s('advanced', lessonText('recoveryReset', 'advancedTitle'), lessonText('recoveryReset', 'advancedDescription'), c('advanced') + ' > summary', {
      prepare: recipe('selected'),
      gesture: 'enter',
      completion: element(c('advanced') + '[open]'),
    }),
    s('mode', lessonText('recoveryReset', 'modeTitle'), lessonText('recoveryReset', 'modeDescription'), c('reset'), { prepare: recipe('advanced') }),
    s('open', lessonText('recoveryReset', 'openTitle'), lessonText('recoveryReset', 'openDescription'), c('reset'), {
      prepare: recipe('advanced'),
      completion: element(recoveryPrompt),
    }),
    s('message', lessonText('recoveryReset', 'messageTitle'), lessonText('recoveryReset', 'messageDescription'), recoveryPrompt + ' .dialog-message', {
      prepare: recipe('prompt'),
    }),
    s('context', lessonText('recoveryReset', 'contextTitle'), lessonText('recoveryReset', 'contextDescription'), recoveryPrompt + ' .dialog-context-list', {
      prepare: recipe('prompt'),
    }),
    s('impact', lessonText('recoveryReset', 'impactTitle'), lessonText('recoveryReset', 'impactDescription'), recoveryPrompt + ' .dialog-impact', {
      prepare: recipe('prompt'),
    }),
    s('cancel', lessonText('recoveryReset', 'cancelTitle'), lessonText('recoveryReset', 'cancelDescription'), recoveryCancel, {
      prepare: recipe('prompt'),
      completion: { kind: 'absent', selector: recoveryPrompt },
    }),
    s('cancelled', lessonText('recoveryReset', 'cancelledTitle'), lessonText('recoveryReset', 'cancelledDescription'), c('list'), {
      prepare: recipe('cancelled'),
    }),
    s('reopen', lessonText('recoveryReset', 'reopenTitle'), lessonText('recoveryReset', 'reopenDescription'), c('reset'), {
      prepare: recipe('cancelled'),
      completion: element(recoveryPrompt),
    }),
    s('confirm', lessonText('recoveryReset', 'confirmTitle'), lessonText('recoveryReset', 'confirmDescription'), recoveryConfirm, {
      prepare: recipe('prompt'),
      completion: { kind: 'text', selector: '.recovery-center__notice--success p', value: resetRecoveryMessage },
    }),
    s('recorded', lessonText('recoveryReset', 'recordedTitle'), lessonText('recoveryReset', 'recordedDescription'), c('list'), { prepare: recipe('reset') }),
    s('return', lessonText('recoveryReset', 'returnTitle'), lessonText('recoveryReset', 'returnDescription'), '[data-tutorial="close-recovery"]', {
      prepare: recipe('reset'),
      completion: element(mergeHead(4)),
    }),
    s('head', lessonText('recoveryReset', 'headTitle'), lessonText('recoveryReset', 'headDescription'), mergeHead(4), { prepare: recipe('result') }),
    s('remote', lessonText('recoveryReset', 'remoteTitle'), lessonText('recoveryReset', 'remoteDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe('result'),
    }),
    s('inspector', lessonText('recoveryReset', 'inspectorTitle'), lessonText('recoveryReset', 'inspectorDescription'), branchControl('inspector-toggle'), {
      prepare: recipe('result'),
      completion: element(branchControl('inspector-toggle') + '[aria-expanded="true"]'),
    }),
    s('tree', lessonText('recoveryReset', 'treeTitle'), lessonText('recoveryReset', 'treeDescription'), '[data-tutorial="open-files"]', {
      prepare: { ...recipe('result'), actions: [...recipe('result').actions!, { expand: branchControl('inspector-toggle') }] },
      completion: element('[data-tutorial="open-files"][aria-pressed="true"]'),
    }),
    s('open-file', lessonText('recoveryReset', 'openFileTitle'), lessonText('recoveryReset', 'openFileDescription'), fileRow('README.md'), {
      prepare: recipe('tree'),
      completion: element(historyViewer()),
    }),
    s('text', lessonText('recoveryReset', 'textTitle'), lessonText('recoveryReset', 'textDescription'), fileTab('text'), {
      prepare: recipe('files'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('files', lessonText('recoveryReset', 'filesTitle'), lessonText('recoveryReset', 'filesDescription'), historyViewer(), { prepare: recipe('files') }),
    s('close-file', lessonText('recoveryReset', 'closeFileTitle'), lessonText('recoveryReset', 'closeFileDescription'), fileControl('close-file'), {
      prepare: recipe('files'),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('finish', lessonText('recoveryReset', 'finishTitle'), lessonText('recoveryReset', 'finishDescription'), mergeHead(4), { prepare: recipe('result') }),
  ],
};
