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
  treeContextClosed,
  treeAll,
  c,
  row,
  element,
  p,
  state,
  paths,
} from './treeLessonHelpers';
const noPaste = '.working-tree-context-menu:not(:has([data-tree-action="paste"]))';
export const TUTORIAL_TREE_MOVE: TutorialChapter = {
  id: 'tree-move',
  section: 'repo',
  title: lessonText('treeMove', 'treeMoveTitle'),
  description: lessonText('treeMove', 'treeMoveDescription'),
  question: lessonText('treeMove', 'treeMoveQuestion'),
  keywords: tutorialKeywords(lessonText('treeMove', 'treeMoveKeywords')),
  steps: [
    s('overview', lessonText('treeMove', 'overviewTitle'), lessonText('treeMove', 'overviewDescription'), row('practice'), { continue: false }),
    s('expand', lessonText('treeMove', 'expandTitle'), lessonText('treeMove', 'expandDescription'), row('practice'), { completion: element(row(paths.note)) }),
    treeContextStep('source-menu', paths.note, 'base', 'cut'),
    s('cut-purpose', lessonText('treeMove', 'cutPurposeTitle'), lessonText('treeMove', 'cutPurposeDescription'), a('cut'), {
      prepare: treeContext('base', paths.note, 'cut'),
    }),
    s('cut', lessonText('treeMove', 'cutTitle'), lessonText('treeMove', 'cutDescription'), a('cut'), {
      prepare: treeContext('base', paths.note, 'cut'),
      completion: treeAll(treeContextClosed, state('base')),
    }),
    s('destination-menu', lessonText('treeMove', 'destinationMenuTitle'), lessonText('treeMove', 'destinationMenuDescription'), row('archive'), {
      prepare: treeHolding('base', paths.note, true),
      gesture: 'contextmenu',
      completion: element(a('paste')),
    }),
    s('paste', lessonText('treeMove', 'pasteTitle'), lessonText('treeMove', 'pasteDescription'), a('paste'), {
      prepare: treeClipboard('base', 'archive', paths.note, true),
      completion: treeAll(treeContextClosed, state('moved')),
    }),
    s('source-index', lessonText('treeMove', 'sourceIndexTitle'), lessonText('treeMove', 'sourceIndexDescription'), row('archive'), { prepare: p('moved') }),
    s('cleared-menu', lessonText('treeMove', 'clearedMenuTitle'), lessonText('treeMove', 'clearedMenuDescription'), row('archive'), {
      prepare: p('moved'),
      gesture: 'contextmenu',
      completion: element(noPaste),
    }),
    s('cleared', lessonText('treeMove', 'clearedTitle'), lessonText('treeMove', 'clearedDescription'), '.working-tree-context-menu__header', {
      prepare: treeContext('moved', 'archive', 'create-file'),
    }),
    s('close-menu', lessonText('treeMove', 'closeMenuTitle'), lessonText('treeMove', 'closeMenuDescription'), row('archive'), {
      prepare: treeContext('moved', 'archive', 'create-file'),
      completion: treeContextClosed,
    }),
    s('open-result', lessonText('treeMove', 'openResultTitle'), lessonText('treeMove', 'openResultDescription'), row(paths.copy), {
      prepare: treePrepare('moved', [{ expand: row('archive') }]),
      completion: element(treeViewer(paths.copy)),
    }),
    s('contents', lessonText('treeMove', 'contentsTitle'), lessonText('treeMove', 'contentsDescription'), c('file-editor'), {
      prepare: treeFile('moved', paths.copy),
    }),
    s('close', lessonText('treeMove', 'closeTitle'), lessonText('treeMove', 'closeDescription'), c('close-file'), {
      prepare: treeFile('moved', paths.copy),
      completion: { kind: 'absent', selector: treeViewer(paths.copy) },
    }),
    s('open-staging', lessonText('treeMove', 'openStagingTitle'), lessonText('treeMove', 'openStagingDescription'), c('open-staging'), {
      prepare: p('moved'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('treeMove', 'finishTitle'), lessonText('treeMove', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('moved'),
    }),
  ].flatMap(withTextViewSteps({ 'open-result': 'archive/note.md' })),
};
