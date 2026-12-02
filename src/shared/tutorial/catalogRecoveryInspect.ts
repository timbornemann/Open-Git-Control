import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { recoveryStep as s, recoveryControl as c, recoveryNavigation, recoveryEntry, recoveryList, recoveryDetail } from './recoveryLessonHelpers';
import {
  inspectRecoveryRecipe as recipe,
  recoveryPrompt,
  recoveryConfirm,
  recoveryCancel,
  inspectedMessage,
  inspectRecoveryName as name,
  inspectedBranchMessage,
} from './recoveryInspectLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, fileRow, fileTab, historyViewer } from './historyLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const closed = { kind: 'absent' as const, selector: recoveryPrompt };
const tree = () => {
  const base = recipe('detached');
  return {
    ...base,
    actions: [
      ...base.actions!,
      { expand: branchControl('inspector-toggle') },
      { click: '[data-tutorial="open-files"]' },
      { waitFor: '[data-tutorial="open-files"][aria-pressed="true"]' },
      { waitFor: fileRow('README.md') },
    ],
    ready: fileRow('README.md'),
  };
};
export const TUTORIAL_RECOVERY_INSPECT: TutorialChapter = {
  id: 'recovery-inspect',
  section: 'repo',
  title: lessonText('recoveryInspect', 'recoveryInspectTitle'),
  description: lessonText('recoveryInspect', 'recoveryInspectDescription'),
  question: lessonText('recoveryInspect', 'recoveryInspectQuestion'),
  keywords: tutorialKeywords(lessonText('recoveryInspect', 'recoveryInspectKeywords')),
  steps: [
    s('scope', lessonText('recoveryInspect', 'scopeTitle'), lessonText('recoveryInspect', 'scopeDescription'), '[data-tutorial="graph"]', {
      prepare: recipe(),
    }),
    s('find', lessonText('recoveryInspect', 'findTitle'), lessonText('recoveryInspect', 'findDescription'), recoveryNavigation, {
      prepare: recipe(),
      completion: element(recoveryList(5)),
    }),
    s('choose', lessonText('recoveryInspect', 'chooseTitle'), lessonText('recoveryInspect', 'chooseDescription'), recoveryEntry(4), {
      prepare: recipe('center'),
      completion: element(recoveryDetail(4)),
    }),
    s('selection', lessonText('recoveryInspect', 'selectionTitle'), lessonText('recoveryInspect', 'selectionDescription'), '.recovery-center__selection-meta', {
      prepare: recipe('selected'),
    }),
    s('advanced', lessonText('recoveryInspect', 'advancedTitle'), lessonText('recoveryInspect', 'advancedDescription'), c('advanced') + ' > summary', {
      prepare: recipe('selected'),
      gesture: 'enter',
      completion: element(c('advanced') + '[open]'),
    }),
    s('inspect-purpose', lessonText('recoveryInspect', 'inspectPurposeTitle'), lessonText('recoveryInspect', 'inspectPurposeDescription'), c('inspect'), {
      prepare: recipe('advanced'),
    }),
    s('open', lessonText('recoveryInspect', 'openTitle'), lessonText('recoveryInspect', 'openDescription'), c('inspect'), {
      prepare: recipe('advanced'),
      completion: element(recoveryPrompt),
    }),
    s('caution', lessonText('recoveryInspect', 'cautionTitle'), lessonText('recoveryInspect', 'cautionDescription'), recoveryPrompt + ' .dialog-message', {
      prepare: recipe('prompt'),
    }),
    s('context', lessonText('recoveryInspect', 'contextTitle'), lessonText('recoveryInspect', 'contextDescription'), recoveryPrompt + ' .dialog-context-list', {
      prepare: recipe('prompt'),
    }),
    s('impact', lessonText('recoveryInspect', 'impactTitle'), lessonText('recoveryInspect', 'impactDescription'), recoveryPrompt + ' .dialog-impact', {
      prepare: recipe('prompt'),
    }),
    s('cancel', lessonText('recoveryInspect', 'cancelTitle'), lessonText('recoveryInspect', 'cancelDescription'), recoveryCancel, {
      prepare: recipe('prompt'),
      completion: closed,
    }),
    s('cancelled', lessonText('recoveryInspect', 'cancelledTitle'), lessonText('recoveryInspect', 'cancelledDescription'), c('inspect'), {
      prepare: recipe('cancelled'),
    }),
    s('reopen', lessonText('recoveryInspect', 'reopenTitle'), lessonText('recoveryInspect', 'reopenDescription'), c('inspect'), {
      prepare: recipe('cancelled'),
      completion: element(recoveryPrompt),
    }),
    s('confirm', lessonText('recoveryInspect', 'confirmTitle'), lessonText('recoveryInspect', 'confirmDescription'), recoveryConfirm, {
      prepare: recipe('prompt'),
      completion: { kind: 'text', selector: '.recovery-center__notice--success p', value: inspectedMessage },
    }),
    s('success', lessonText('recoveryInspect', 'successTitle'), lessonText('recoveryInspect', 'successDescription'), c('list'), {
      prepare: recipe('inspected'),
    }),
    s('return', lessonText('recoveryInspect', 'returnTitle'), lessonText('recoveryInspect', 'returnDescription'), '[data-tutorial="close-recovery"]', {
      prepare: recipe('inspected'),
      completion: element(mergeHead(4)),
    }),
    s('detached', lessonText('recoveryInspect', 'detachedTitle'), lessonText('recoveryInspect', 'detachedDescription'), mergeHead(4), {
      prepare: recipe('detached'),
    }),
    s('main', lessonText('recoveryInspect', 'mainTitle'), lessonText('recoveryInspect', 'mainDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe('detached'),
    }),
    s('inspector', lessonText('recoveryInspect', 'inspectorTitle'), lessonText('recoveryInspect', 'inspectorDescription'), branchControl('inspector-toggle'), {
      prepare: recipe('detached'),
      completion: element(branchControl('inspector-toggle') + '[aria-expanded="true"]'),
    }),
    s('tree', lessonText('recoveryInspect', 'treeTitle'), lessonText('recoveryInspect', 'treeDescription'), '[data-tutorial="open-files"]', {
      prepare: { ...recipe('detached'), actions: [...recipe('detached').actions!, { expand: branchControl('inspector-toggle') }] },
      completion: element('[data-tutorial="open-files"][aria-pressed="true"]'),
    }),
    s('open-file', lessonText('recoveryInspect', 'openFileTitle'), lessonText('recoveryInspect', 'openFileDescription'), fileRow('README.md'), {
      prepare: tree(),
      completion: element(historyViewer()),
    }),
    s('text', lessonText('recoveryInspect', 'textTitle'), lessonText('recoveryInspect', 'textDescription'), fileTab('text'), {
      prepare: recipe('files'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('files', lessonText('recoveryInspect', 'filesTitle'), lessonText('recoveryInspect', 'filesDescription'), historyViewer(), { prepare: recipe('files') }),
    s('close-file', lessonText('recoveryInspect', 'closeFileTitle'), lessonText('recoveryInspect', 'closeFileDescription'), fileControl('close-file'), {
      prepare: recipe('files'),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('find-again', lessonText('recoveryInspect', 'findAgainTitle'), lessonText('recoveryInspect', 'findAgainDescription'), recoveryNavigation, {
      prepare: recipe('detached'),
      completion: element(recoveryList(6)),
    }),
    s('name', lessonText('recoveryInspect', 'nameTitle'), lessonText('recoveryInspect', 'nameDescription'), c('branch-name'), {
      prepare: recipe('reopened'),
      completion: { kind: 'value', selector: c('branch-name'), value: [name, name] },
    }),
    s('create', lessonText('recoveryInspect', 'createTitle'), lessonText('recoveryInspect', 'createDescription'), c('create-branch'), {
      prepare: recipe('named'),
      completion: { kind: 'text', selector: '.recovery-center__notice--success p', value: inspectedBranchMessage },
    }),
    s(
      'return-final',
      lessonText('recoveryInspect', 'returnFinalTitle'),
      lessonText('recoveryInspect', 'returnFinalDescription'),
      '[data-tutorial="close-recovery"]',
      { prepare: recipe('branched'), completion: element(mergeHead(4)) },
    ),
    s('finish', lessonText('recoveryInspect', 'finishTitle'), lessonText('recoveryInspect', 'finishDescription'), mergeHead(4), { prepare: recipe('result') }),
  ],
};
