import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe as recipe, rebaseControl } from './rebasePauseLessonHelpers';
import { rebasePauseStartingSteps } from './rebasePauseStartingSteps';
import { REBASE_ABORT_DRAFT } from './rebasePauseExamples';
import { conflictControl as c, conflictStage } from './conflictLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { graphRow, historyViewer } from './historyLessonHelpers';
import { fileControl, fileRow, fileTab } from './fileLessonHelpers';
import { tree } from './stagingLessonHelpers';
const confirm = '.dialog-modal [data-dialog-action="confirm"]',
  cancel = '.dialog-modal [data-dialog-action="cancel"]';
function restored(file = false) {
  const base = recipe('abort', 'aborted'),
    actions = [
      ...base.actions!,
      { click: fileControl('open-files') },
      { waitFor: fileControl('open-files') + '[aria-pressed="true"]' },
      { waitFor: fileRow('README.md') },
    ];
  if (file) actions.push({ click: fileRow('README.md') }, { waitFor: historyViewer() }, { click: fileTab('text') });
  return { ...base, actions, ready: file ? historyViewer() + '[data-tab="text"]' : fileRow('README.md') };
}
export const TUTORIAL_REBASE_ABORT: TutorialChapter = {
  id: 'rebase-abort',
  section: 'repo',
  title: lessonText('rebaseAbort', 'rebaseAbortTitle'),
  description: lessonText('rebaseAbort', 'rebaseAbortDescription'),
  question: lessonText('rebaseAbort', 'rebaseAbortQuestion'),
  keywords: tutorialKeywords(lessonText('rebaseAbort', 'rebaseAbortKeywords')),
  steps: [
    s('scope', lessonText('rebaseAbort', 'scopeTitle'), lessonText('rebaseAbort', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe('abort') }),
    ...rebasePauseStartingSteps('abort'),
    s(
      'abort-open-file',
      lessonText('rebaseAbort', 'abortOpenFileTitle'),
      lessonText('rebaseAbort', 'abortOpenFileDescription'),
      c('open') + '[data-conflict-path="README.md"]',
      { prepare: recipe('abort', 'staging'), completion: element(c('editor')) },
    ),
    s('abort-draft', lessonText('rebaseAbort', 'abortDraftTitle'), lessonText('rebaseAbort', 'abortDraftDescription'), c('manual'), {
      prepare: recipe('abort', 'conflicts'),
      completion: { kind: 'value', selector: c('content'), value: REBASE_ABORT_DRAFT },
    }),
    s('abort-save', lessonText('rebaseAbort', 'abortSaveTitle'), lessonText('rebaseAbort', 'abortSaveDescription'), c('save'), {
      prepare: recipe('abort', 'chosen'),
      completion: element(conflictStage('false')),
    }),
    s('abort-saved', lessonText('rebaseAbort', 'abortSavedTitle'), lessonText('rebaseAbort', 'abortSavedDescription'), c('editor'), {
      prepare: recipe('abort', 'resolution-saved'),
    }),
    s('abort-open', lessonText('rebaseAbort', 'abortOpenTitle'), lessonText('rebaseAbort', 'abortOpenDescription'), rebaseControl('abort'), {
      prepare: recipe('abort', 'resolution-saved'),
      completion: element(confirm),
    }),
    s(
      'abort-command',
      lessonText('rebaseAbort', 'abortCommandTitle'),
      lessonText('rebaseAbort', 'abortCommandDescription'),
      '.dialog-modal .dialog-context-list dd',
      { prepare: recipe('abort', 'abort-review') },
    ),
    s('abort-impact', lessonText('rebaseAbort', 'abortImpactTitle'), lessonText('rebaseAbort', 'abortImpactDescription'), '.dialog-modal .dialog-impact', {
      prepare: recipe('abort', 'abort-review'),
    }),
    s('abort-cancel', lessonText('rebaseAbort', 'abortCancelTitle'), lessonText('rebaseAbort', 'abortCancelDescription'), cancel, {
      prepare: recipe('abort', 'abort-review'),
      completion: { kind: 'absent', selector: '.dialog-modal' },
    }),
    s('abort-cancelled', lessonText('rebaseAbort', 'abortCancelledTitle'), lessonText('rebaseAbort', 'abortCancelledDescription'), c('content'), {
      prepare: recipe('abort', 'cancelled'),
    }),
    s('abort-reopen', lessonText('rebaseAbort', 'abortReopenTitle'), lessonText('rebaseAbort', 'abortReopenDescription'), rebaseControl('abort'), {
      prepare: recipe('abort', 'cancelled'),
      completion: element(confirm),
    }),
    s('abort-confirm', lessonText('rebaseAbort', 'abortConfirmTitle'), lessonText('rebaseAbort', 'abortConfirmDescription'), confirm, {
      prepare: recipe('abort', 'abort-review'),
      action: 'aborted',
      completion: {
        kind: 'all',
        conditions: [
          element(mergeHead(4)),
          tree([], [], [], { content: [{ path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'latest' } }] }),
        ],
      },
    }),
    s('abort-restored', lessonText('rebaseAbort', 'abortRestoredTitle'), lessonText('rebaseAbort', 'abortRestoredDescription'), mergeHead(4), {
      prepare: recipe('abort', 'aborted'),
    }),
    s(
      'abort-other-refs',
      lessonText('rebaseAbort', 'abortOtherRefsTitle'),
      lessonText('rebaseAbort', 'abortOtherRefsDescription'),
      graphRow(2) + ' .commit-refs',
      { prepare: recipe('abort', 'aborted') },
    ),
    s('abort-tree', lessonText('rebaseAbort', 'abortTreeTitle'), lessonText('rebaseAbort', 'abortTreeDescription'), fileControl('open-files'), {
      prepare: recipe('abort', 'aborted'),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('abort-read', lessonText('rebaseAbort', 'abortReadTitle'), lessonText('rebaseAbort', 'abortReadDescription'), fileRow('README.md'), {
      prepare: restored(),
      completion: element(historyViewer()),
    }),
    s('abort-text', lessonText('rebaseAbort', 'abortTextTitle'), lessonText('rebaseAbort', 'abortTextDescription'), fileTab('text'), {
      prepare: restored(true),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('abort-work', lessonText('rebaseAbort', 'abortWorkTitle'), lessonText('rebaseAbort', 'abortWorkDescription'), historyViewer(), {
      prepare: restored(true),
    }),
    s('abort-close', lessonText('rebaseAbort', 'abortCloseTitle'), lessonText('rebaseAbort', 'abortCloseDescription'), fileControl('close-file'), {
      prepare: restored(true),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
  ],
};
