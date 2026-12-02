import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  treeStep as s,
  treeAction as a,
  treeContext,
  treeContextStep,
  treeClipboard,
  treeHolding,
  treePrepare,
  treeFile,
  treeViewer,
  treeClosed,
  treeContextClosed,
  treeAll,
  c,
  row,
  element,
  p,
  state,
  paths,
  dialog,
  confirmDialog,
  cancelDialog,
} from './treeLessonHelpers';
const both = `${dialog} [data-dialog-action="secondary"]`;
export const TUTORIAL_TREE_COPY: TutorialChapter = {
  id: 'tree-copy',
  section: 'repo',
  title: lessonText('treeCopy', 'treeCopyTitle'),
  description: lessonText('treeCopy', 'treeCopyDescription'),
  question: lessonText('treeCopy', 'treeCopyQuestion'),
  keywords: tutorialKeywords(lessonText('treeCopy', 'treeCopyKeywords')),
  steps: [
    s('overview', lessonText('treeCopy', 'overviewTitle'), lessonText('treeCopy', 'overviewDescription'), row('practice'), { continue: false }),
    s('expand', lessonText('treeCopy', 'expandTitle'), lessonText('treeCopy', 'expandDescription'), row('practice'), { completion: element(row(paths.note)) }),
    treeContextStep('source-menu', paths.note, 'base', 'copy'),
    s('copy-purpose', lessonText('treeCopy', 'copyPurposeTitle'), lessonText('treeCopy', 'copyPurposeDescription'), a('copy'), {
      prepare: treeContext('base', paths.note, 'copy'),
    }),
    s('copy', lessonText('treeCopy', 'copyTitle'), lessonText('treeCopy', 'copyDescription'), a('copy'), {
      prepare: treeContext('base', paths.note, 'copy'),
      completion: treeAll(treeContextClosed, state('base')),
    }),
    s('destination-menu', lessonText('treeCopy', 'destinationMenuTitle'), lessonText('treeCopy', 'destinationMenuDescription'), row('archive'), {
      prepare: treeHolding('base'),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('paste', lessonText('treeCopy', 'pasteTitle'), lessonText('treeCopy', 'pasteDescription'), a('paste'), {
      prepare: treeClipboard('base', 'archive'),
      completion: treeAll(treeContextClosed, state('copied')),
    }),
    s('expand-destination', lessonText('treeCopy', 'expandDestinationTitle'), lessonText('treeCopy', 'expandDestinationDescription'), row('archive'), {
      prepare: p('copied'),
      completion: element(row(paths.copy)),
    }),
    s('first-result', lessonText('treeCopy', 'firstResultTitle'), lessonText('treeCopy', 'firstResultDescription'), row(paths.copy), {
      prepare: treePrepare('copied', [{ expand: row('archive') }]),
    }),
    s('repeat-menu', lessonText('treeCopy', 'repeatMenuTitle'), lessonText('treeCopy', 'repeatMenuDescription'), row('archive'), {
      prepare: treeHolding('copied'),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('repeat-paste', lessonText('treeCopy', 'repeatPasteTitle'), lessonText('treeCopy', 'repeatPasteDescription'), a('paste'), {
      prepare: treeClipboard('copied', 'archive'),
      completion: element(confirmDialog),
    }),
    s('collision', lessonText('treeCopy', 'collisionTitle'), lessonText('treeCopy', 'collisionDescription'), dialog, {
      prepare: treeClipboard('copied', 'archive', paths.note, false, true),
    }),
    s('cancel', lessonText('treeCopy', 'cancelTitle'), lessonText('treeCopy', 'cancelDescription'), cancelDialog, {
      prepare: treeClipboard('copied', 'archive', paths.note, false, true),
      completion: treeClosed('copied'),
    }),
    s('both-menu', lessonText('treeCopy', 'bothMenuTitle'), lessonText('treeCopy', 'bothMenuDescription'), row('archive'), {
      prepare: treeHolding('copied'),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('both-paste', lessonText('treeCopy', 'bothPasteTitle'), lessonText('treeCopy', 'bothPasteDescription'), a('paste'), {
      prepare: treeClipboard('copied', 'archive'),
      completion: element(both),
    }),
    s('both-purpose', lessonText('treeCopy', 'bothPurposeTitle'), lessonText('treeCopy', 'bothPurposeDescription'), both, {
      prepare: treeClipboard('copied', 'archive', paths.note, false, true),
    }),
    s('keep-both', lessonText('treeCopy', 'keepBothTitle'), lessonText('treeCopy', 'keepBothDescription'), both, {
      prepare: treeClipboard('copied', 'archive', paths.note, false, true),
      completion: treeClosed('kept-both'),
    }),
    s('open-copy', lessonText('treeCopy', 'openCopyTitle'), lessonText('treeCopy', 'openCopyDescription'), row(paths.both), {
      prepare: treePrepare('kept-both', [{ expand: row('archive') }]),
      completion: element(treeViewer(paths.both)),
    }),
    s('read-copy', lessonText('treeCopy', 'readCopyTitle'), lessonText('treeCopy', 'readCopyDescription'), c('file-editor'), {
      prepare: treeFile('kept-both', paths.both),
    }),
    s('close', lessonText('treeCopy', 'closeTitle'), lessonText('treeCopy', 'closeDescription'), c('close-file'), {
      prepare: treeFile('kept-both', paths.both),
      completion: { kind: 'absent', selector: treeViewer(paths.both) },
    }),
    s('open-staging', lessonText('treeCopy', 'openStagingTitle'), lessonText('treeCopy', 'openStagingDescription'), c('open-staging'), {
      prepare: p('kept-both'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('treeCopy', 'finishTitle'), lessonText('treeCopy', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('kept-both'),
    }),
  ].flatMap(withTextViewSteps({ 'open-copy': 'archive/note (copy).md' })),
};
