import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialCompletion } from './types';
import { conflictStep as s, conflictControl as c } from './conflictLessonHelpers';
import { conflictAbortRecipe as seed } from './conflictAbortHelpers';
import { mergeHead, mergeDialog, mergeConfirm, mergeCancel, mergeContext, element } from './mergeLessonHelpers';
import { historyViewer } from './historyLessonHelpers';
import { fileControl, fileRow } from './fileLessonHelpers';
const aborted: TutorialCompletion = {
  kind: 'all',
  conditions: [
    { kind: 'absent', selector: mergeConfirm },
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
export const TUTORIAL_CONFLICT_ABORT: TutorialChapter = {
  id: 'conflicts-abort',
  section: 'repo',
  title: lessonText('conflictAbort', 'conflictsAbortTitle'),
  description: lessonText('conflictAbort', 'conflictsAbortDescription'),
  question: lessonText('conflictAbort', 'conflictsAbortQuestion'),
  keywords: tutorialKeywords(lessonText('conflictAbort', 'conflictsAbortKeywords')),
  steps: [
    s('overview', lessonText('conflictAbort', 'overviewTitle'), lessonText('conflictAbort', 'overviewDescription'), c('editor'), {
      continue: false,
      prepare: seed(),
    }),
    s('saved-content', lessonText('conflictAbort', 'savedContentTitle'), lessonText('conflictAbort', 'savedContentDescription'), c('content'), {
      prepare: seed(),
    }),
    s('open', lessonText('conflictAbort', 'openTitle'), lessonText('conflictAbort', 'openDescription'), c('abort'), {
      prepare: seed(),
      completion: element(mergeDialog),
    }),
    s(
      'consequences',
      lessonText('conflictAbort', 'consequencesTitle'),
      lessonText('conflictAbort', 'consequencesDescription'),
      mergeDialog + ' .dialog-message',
      { prepare: seed('review') },
    ),
    s('action', lessonText('conflictAbort', 'actionTitle'), lessonText('conflictAbort', 'actionDescription'), mergeContext(1), { prepare: seed('review') }),
    s('cancel', lessonText('conflictAbort', 'cancelTitle'), lessonText('conflictAbort', 'cancelDescription'), mergeCancel, {
      prepare: seed('review'),
      completion: { kind: 'absent', selector: mergeConfirm },
    }),
    s('kept', lessonText('conflictAbort', 'keptTitle'), lessonText('conflictAbort', 'keptDescription'), c('content'), { prepare: seed('cancelled') }),
    s('open-again', lessonText('conflictAbort', 'openAgainTitle'), lessonText('conflictAbort', 'openAgainDescription'), c('abort'), {
      prepare: seed('cancelled'),
      completion: element(mergeDialog),
    }),
    s('confirm', lessonText('conflictAbort', 'confirmTitle'), lessonText('conflictAbort', 'confirmDescription'), mergeConfirm, {
      prepare: seed('review'),
      completion: aborted,
    }),
    s('restored', lessonText('conflictAbort', 'restoredTitle'), lessonText('conflictAbort', 'restoredDescription'), mergeHead(4), { prepare: seed('aborted') }),
    s('open-tree', lessonText('conflictAbort', 'openTreeTitle'), lessonText('conflictAbort', 'openTreeDescription'), fileControl('open-files'), {
      prepare: seed('aborted'),
      completion: element(fileControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('open-readme', lessonText('conflictAbort', 'openReadmeTitle'), lessonText('conflictAbort', 'openReadmeDescription'), fileRow('README.md'), {
      prepare: seed('aborted', 'tree'),
      completion: element(historyViewer()),
    }),
    s('contents', lessonText('conflictAbort', 'contentsTitle'), lessonText('conflictAbort', 'contentsDescription'), historyViewer(), {
      prepare: seed('aborted', 'work'),
    }),
    s('close-file', lessonText('conflictAbort', 'closeFileTitle'), lessonText('conflictAbort', 'closeFileDescription'), fileControl('close-file'), {
      prepare: seed('aborted', 'work'),
      completion: { kind: 'absent', selector: historyViewer() },
    }),
    s('finish', lessonText('conflictAbort', 'finishTitle'), lessonText('conflictAbort', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: seed('aborted'),
    }),
  ].flatMap(withTextViewSteps({ 'open-readme': 'README.md' })),
};
