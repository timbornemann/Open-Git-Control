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
export const TUTORIAL_TREE_REPLACE: TutorialChapter = {
  id: 'tree-replace',
  section: 'repo',
  title: lessonText('treeReplace', 'treeReplaceTitle'),
  description: lessonText('treeReplace', 'treeReplaceDescription'),
  question: lessonText('treeReplace', 'treeReplaceQuestion'),
  keywords: tutorialKeywords(lessonText('treeReplace', 'treeReplaceKeywords')),
  steps: [
    s('overview', lessonText('treeReplace', 'overviewTitle'), lessonText('treeReplace', 'overviewDescription'), row('variant'), {
      continue: false,
      prepare: p('kept-both'),
    }),
    s('expand', lessonText('treeReplace', 'expandTitle'), lessonText('treeReplace', 'expandDescription'), row('variant'), {
      prepare: p('kept-both'),
      completion: element(row(paths.variant)),
    }),
    s('open-source', lessonText('treeReplace', 'openSourceTitle'), lessonText('treeReplace', 'openSourceDescription'), row(paths.variant), {
      prepare: treePrepare('kept-both', [{ expand: row('variant') }]),
      completion: element(treeViewer(paths.variant)),
    }),
    s('source-content', lessonText('treeReplace', 'sourceContentTitle'), lessonText('treeReplace', 'sourceContentDescription'), c('file-editor'), {
      prepare: treeFile('kept-both', paths.variant),
    }),
    s('close-source', lessonText('treeReplace', 'closeSourceTitle'), lessonText('treeReplace', 'closeSourceDescription'), c('close-file'), {
      prepare: treeFile('kept-both', paths.variant),
      completion: { kind: 'absent', selector: treeViewer(paths.variant) },
    }),
    treeContextStep('source-menu', paths.variant, 'kept-both', 'copy'),
    s('copy', lessonText('treeReplace', 'copyTitle'), lessonText('treeReplace', 'copyDescription'), a('copy'), {
      prepare: treeContext('kept-both', paths.variant, 'copy'),
      completion: treeAll(treeContextClosed, state('kept-both')),
    }),
    s('destination-menu', lessonText('treeReplace', 'destinationMenuTitle'), lessonText('treeReplace', 'destinationMenuDescription'), row('archive'), {
      prepare: treeHolding('kept-both', paths.variant),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('paste', lessonText('treeReplace', 'pasteTitle'), lessonText('treeReplace', 'pasteDescription'), a('paste'), {
      prepare: treeClipboard('kept-both', 'archive', paths.variant),
      completion: element(confirmDialog),
    }),
    s('warning', lessonText('treeReplace', 'warningTitle'), lessonText('treeReplace', 'warningDescription'), dialog, {
      prepare: treeClipboard('kept-both', 'archive', paths.variant, false, true),
    }),
    s('cancel', lessonText('treeReplace', 'cancelTitle'), lessonText('treeReplace', 'cancelDescription'), cancelDialog, {
      prepare: treeClipboard('kept-both', 'archive', paths.variant, false, true),
      completion: treeClosed('kept-both'),
    }),
    s('repeat-menu', lessonText('treeReplace', 'repeatMenuTitle'), lessonText('treeReplace', 'repeatMenuDescription'), row('archive'), {
      prepare: treeHolding('kept-both', paths.variant),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('repeat-paste', lessonText('treeReplace', 'repeatPasteTitle'), lessonText('treeReplace', 'repeatPasteDescription'), a('paste'), {
      prepare: treeClipboard('kept-both', 'archive', paths.variant),
      completion: element(confirmDialog),
    }),
    s('replace', lessonText('treeReplace', 'replaceTitle'), lessonText('treeReplace', 'replaceDescription'), confirmDialog, {
      prepare: treeClipboard('kept-both', 'archive', paths.variant, false, true),
      completion: treeClosed('replaced'),
    }),
    s('expand-result', lessonText('treeReplace', 'expandResultTitle'), lessonText('treeReplace', 'expandResultDescription'), row('archive'), {
      prepare: p('replaced'),
      completion: element(row(paths.copy)),
    }),
    s('open-result', lessonText('treeReplace', 'openResultTitle'), lessonText('treeReplace', 'openResultDescription'), row(paths.copy), {
      prepare: treePrepare('replaced', [{ expand: row('archive') }]),
      completion: element(treeViewer(paths.copy)),
    }),
    s('result', lessonText('treeReplace', 'resultTitle'), lessonText('treeReplace', 'resultDescription'), c('file-editor'), {
      prepare: treeFile('replaced', paths.copy),
    }),
    s('close', lessonText('treeReplace', 'closeTitle'), lessonText('treeReplace', 'closeDescription'), c('close-file'), {
      prepare: treeFile('replaced', paths.copy),
      completion: { kind: 'absent', selector: treeViewer(paths.copy) },
    }),
    s('finish', lessonText('treeReplace', 'finishTitle'), lessonText('treeReplace', 'finishDescription'), row('archive'), { prepare: p('replaced') }),
  ].flatMap(withTextViewSteps({ 'open-source': 'variant/note.md', 'open-result': 'archive/note.md' })),
};
