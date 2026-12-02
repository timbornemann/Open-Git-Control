import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { diffStep as s, diffControl as c, diffRow as row, block, blockControl as button, diffRecipe as seed, diffState, viewer } from './diffLessonHelpers';
import { dialog, confirmDialog, cancelDialog, element } from './stagingLessonHelpers';
import { hunkText } from './hunkLessonExamples';
const before = seed('first');
const after = seed('first', 'unstaged', { click: [button('discard')], submit: confirmDialog, ready: '.diff-empty-state' });
const closed = seed('first', 'unstaged', { edits: [{ path: 'README.md', content: hunkText('first') }] });

export const TUTORIAL_DIFF_DISCARD: TutorialChapter = {
  id: 'diff-hunk-discard',
  section: 'repo',
  title: lessonText('diffDiscard', 'diffHunkDiscardTitle'),
  description: lessonText('diffDiscard', 'diffHunkDiscardDescription'),
  question: lessonText('diffDiscard', 'diffHunkDiscardQuestion'),
  keywords: tutorialKeywords(lessonText('diffDiscard', 'diffHunkDiscardKeywords')),
  steps: [
    s('overview', lessonText('diffDiscard', 'overviewTitle'), lessonText('diffDiscard', 'overviewDescription'), row('unstaged'), {
      continue: false,
      openView: undefined,
      prepare: before,
    }),
    s('open-diff', lessonText('diffDiscard', 'openDiffTitle'), lessonText('diffDiscard', 'openDiffDescription'), row('unstaged'), {
      openView: undefined,
      prepare: before,
      completion: element(`${viewer}[data-source="unstaged"] ${block()}`),
    }),
    s('remaining', lessonText('diffDiscard', 'remainingTitle'), lessonText('diffDiscard', 'remainingDescription'), block(), { prepare: before }),
    s('scope', lessonText('diffDiscard', 'scopeTitle'), lessonText('diffDiscard', 'scopeDescription'), button('discard'), { prepare: before }),
    s('open-confirm', lessonText('diffDiscard', 'openConfirmTitle'), lessonText('diffDiscard', 'openConfirmDescription'), button('discard'), {
      prepare: before,
      completion: element(dialog),
    }),
    s('warning', lessonText('diffDiscard', 'warningTitle'), lessonText('diffDiscard', 'warningDescription'), dialog, {
      prepare: seed('first', 'unstaged', { click: [button('discard')] }),
    }),
    s('cancel', lessonText('diffDiscard', 'cancelTitle'), lessonText('diffDiscard', 'cancelDescription'), cancelDialog, {
      prepare: seed('first', 'unstaged', { click: [button('discard')] }),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('preserved', lessonText('diffDiscard', 'preservedTitle'), lessonText('diffDiscard', 'preservedDescription'), block(), { prepare: before }),
    s('reopen', lessonText('diffDiscard', 'reopenTitle'), lessonText('diffDiscard', 'reopenDescription'), button('discard'), {
      prepare: before,
      completion: element(dialog),
    }),
    s('confirm-discard', lessonText('diffDiscard', 'confirmDiscardTitle'), lessonText('diffDiscard', 'confirmDiscardDescription'), confirmDialog, {
      prepare: seed('first', 'unstaged', { click: [button('discard')] }),
      completion: diffState('first', 'first'),
    }),
    s('result', lessonText('diffDiscard', 'resultTitle'), lessonText('diffDiscard', 'resultDescription'), '.diff-empty-state', { prepare: after }),
    s('close-diff', lessonText('diffDiscard', 'closeDiffTitle'), lessonText('diffDiscard', 'closeDiffDescription'), c('close-file'), {
      prepare: after,
      completion: { kind: 'absent', selector: viewer },
    }),
    s('staged-result', lessonText('diffDiscard', 'stagedResultTitle'), lessonText('diffDiscard', 'stagedResultDescription'), row('staged'), {
      openView: undefined,
      prepare: closed,
    }),
    s('finish', lessonText('diffDiscard', 'finishTitle'), lessonText('diffDiscard', 'finishDescription'), c('staging'), {
      openView: undefined,
      prepare: closed,
    }),
  ],
};
