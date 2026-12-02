import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import { cherryPickStep as s, cherryPickRecipe as recipe, cherryControl } from './cherryPickConflictHelpers';
import { conflictControl as c } from './conflictLessonHelpers';
import { mergeHead, mergeDialog, mergeConfirm, mergeCancel, mergeContext, element } from './mergeLessonHelpers';
import { graphRow, historyViewer, fileRow, fileTab } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
const closed = { kind: 'absent' as const, selector: mergeDialog };
const aborted: TutorialCompletion = {
  kind: 'all',
  conditions: [
    closed,
    { kind: 'absent', selector: c('section') },
    element(mergeHead(4)),
    {
      kind: 'working-tree',
      staged: [],
      unstaged: [],
      untracked: [],
      content: [{ path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'latest' } }],
    },
  ],
};
export const TUTORIAL_CHERRY_PICK_ABORT: TutorialChapter = {
  id: 'cherry-pick-abort',
  section: 'repo',
  title: lessonText('cherryPickAbort', 'cherryPickAbortTitle'),
  description: lessonText('cherryPickAbort', 'cherryPickAbortDescription'),
  question: lessonText('cherryPickAbort', 'cherryPickAbortQuestion'),
  keywords: tutorialKeywords(lessonText('cherryPickAbort', 'cherryPickAbortKeywords')),
  steps: [
    s('scope', lessonText('cherryPickAbort', 'scopeTitle'), lessonText('cherryPickAbort', 'scopeDescription'), c('editor'), { prepare: recipe('saved') }),
    s('saved', lessonText('cherryPickAbort', 'savedTitle'), lessonText('cherryPickAbort', 'savedDescription'), c('content'), { prepare: recipe('saved') }),
    s('operation', lessonText('cherryPickAbort', 'operationTitle'), lessonText('cherryPickAbort', 'operationDescription'), cherryControl('actions'), {
      prepare: recipe('saved'),
    }),
    s('close-purpose', lessonText('cherryPickAbort', 'closePurposeTitle'), lessonText('cherryPickAbort', 'closePurposeDescription'), c('close'), {
      prepare: recipe('saved'),
    }),
    s('open', lessonText('cherryPickAbort', 'openTitle'), lessonText('cherryPickAbort', 'openDescription'), cherryControl('abort'), {
      prepare: recipe('saved'),
      completion: element(mergeDialog),
    }),
    s('message', lessonText('cherryPickAbort', 'messageTitle'), lessonText('cherryPickAbort', 'messageDescription'), mergeDialog + ' .dialog-message', {
      prepare: recipe('review'),
    }),
    s('command', lessonText('cherryPickAbort', 'commandTitle'), lessonText('cherryPickAbort', 'commandDescription'), mergeContext(1), {
      prepare: recipe('review'),
    }),
    s('impact', lessonText('cherryPickAbort', 'impactTitle'), lessonText('cherryPickAbort', 'impactDescription'), mergeDialog + ' .dialog-impact', {
      prepare: recipe('review'),
    }),
    s('cancel', lessonText('cherryPickAbort', 'cancelTitle'), lessonText('cherryPickAbort', 'cancelDescription'), mergeCancel, {
      prepare: recipe('review'),
      completion: closed,
    }),
    s('kept', lessonText('cherryPickAbort', 'keptTitle'), lessonText('cherryPickAbort', 'keptDescription'), c('content'), { prepare: recipe('cancelled') }),
    s('still-pending', lessonText('cherryPickAbort', 'stillPendingTitle'), lessonText('cherryPickAbort', 'stillPendingDescription'), cherryControl('actions'), {
      prepare: recipe('cancelled'),
    }),
    s('open-again', lessonText('cherryPickAbort', 'openAgainTitle'), lessonText('cherryPickAbort', 'openAgainDescription'), cherryControl('abort'), {
      prepare: recipe('cancelled'),
      completion: element(mergeDialog),
    }),
    s('review', lessonText('cherryPickAbort', 'reviewTitle'), lessonText('cherryPickAbort', 'reviewDescription'), mergeDialog + ' .dialog-impact', {
      prepare: recipe('review'),
    }),
    s('confirm', lessonText('cherryPickAbort', 'confirmTitle'), lessonText('cherryPickAbort', 'confirmDescription'), mergeConfirm, {
      prepare: recipe('review'),
      completion: aborted,
    }),
    s('head', lessonText('cherryPickAbort', 'headTitle'), lessonText('cherryPickAbort', 'headDescription'), mergeHead(4), { prepare: recipe('aborted') }),
    s('source', lessonText('cherryPickAbort', 'sourceTitle'), lessonText('cherryPickAbort', 'sourceDescription'), graphRow(5) + ' .commit-refs', {
      prepare: recipe('aborted'),
    }),
    s('open-tree', lessonText('cherryPickAbort', 'openTreeTitle'), lessonText('cherryPickAbort', 'openTreeDescription'), fileControl('open-files'), {
      prepare: recipe('aborted'),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-file', lessonText('cherryPickAbort', 'openFileTitle'), lessonText('cherryPickAbort', 'openFileDescription'), fileRow('README.md'), {
      prepare: recipe('aborted', 'tree'),
      completion: element(historyViewer()),
    }),
    s('text', lessonText('cherryPickAbort', 'textTitle'), lessonText('cherryPickAbort', 'textDescription'), fileTab('text'), {
      prepare: recipe('aborted', 'work'),
      completion: element(historyViewer() + '[data-tab="text"]'),
    }),
    s('contents', lessonText('cherryPickAbort', 'contentsTitle'), lessonText('cherryPickAbort', 'contentsDescription'), historyViewer(), {
      prepare: recipe('aborted', 'work'),
    }),
    s('close-file', lessonText('cherryPickAbort', 'closeFileTitle'), lessonText('cherryPickAbort', 'closeFileDescription'), fileControl('close-file'), {
      prepare: recipe('aborted', 'work'),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('done', lessonText('cherryPickAbort', 'doneTitle'), lessonText('cherryPickAbort', 'doneDescription'), mergeHead(4), { prepare: recipe('aborted') }),
  ],
};
