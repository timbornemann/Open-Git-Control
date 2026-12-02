import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  treeStep as s,
  treeAction as a,
  treeContext,
  treeInput,
  treePrepare,
  treeFile,
  treeViewer,
  treeValue,
  treeClosed,
  treeAll,
  named,
  nameField,
  c,
  row,
  editor,
  element,
  p,
  state,
  paths,
  content,
  dialog,
  confirmDialog,
  cancelDialog,
} from './treeLessonHelpers';
const root = a('root-menu');
const scratch = row('scratch');
export const TUTORIAL_TREE_CREATE: TutorialChapter = {
  id: 'tree-create',
  section: 'repo',
  title: lessonText('treeCreate', 'treeCreateTitle'),
  description: lessonText('treeCreate', 'treeCreateDescription'),
  question: lessonText('treeCreate', 'treeCreateQuestion'),
  keywords: tutorialKeywords(lessonText('treeCreate', 'treeCreateKeywords')),
  steps: [
    s('overview', lessonText('treeCreate', 'overviewTitle'), lessonText('treeCreate', 'overviewDescription'), root, { continue: false }),
    s('root-menu', lessonText('treeCreate', 'rootMenuTitle'), lessonText('treeCreate', 'rootMenuDescription'), root, {
      completion: element(a('create-folder')),
    }),
    s('folder-action', lessonText('treeCreate', 'folderActionTitle'), lessonText('treeCreate', 'folderActionDescription'), a('create-folder'), {
      prepare: treeContext('base', '', 'create-folder'),
      completion: element(nameField),
    }),
    s('folder-dialog', lessonText('treeCreate', 'folderDialogTitle'), lessonText('treeCreate', 'folderDialogDescription'), dialog, {
      prepare: treeInput('base', '', 'create-folder'),
    }),
    s('folder-name', lessonText('treeCreate', 'folderNameTitle'), lessonText('treeCreate', 'folderNameDescription'), nameField, {
      prepare: treeInput('base', '', 'create-folder'),
      completion: named('scratch'),
    }),
    s('create-folder', lessonText('treeCreate', 'createFolderTitle'), lessonText('treeCreate', 'createFolderDescription'), confirmDialog, {
      prepare: treeInput('base', '', 'create-folder', 'scratch'),
      completion: treeAll(element(scratch), treeClosed('empty-folder')),
    }),
    s('empty-folder', lessonText('treeCreate', 'emptyFolderTitle'), lessonText('treeCreate', 'emptyFolderDescription'), scratch, {
      prepare: p('empty-folder'),
    }),
    s('folder-menu', lessonText('treeCreate', 'folderMenuTitle'), lessonText('treeCreate', 'folderMenuDescription'), scratch, {
      prepare: p('empty-folder'),
      gesture: 'contextmenu',
      completion: element(a('create-file')),
    }),
    s('file-action', lessonText('treeCreate', 'fileActionTitle'), lessonText('treeCreate', 'fileActionDescription'), a('create-file'), {
      prepare: treeContext('empty-folder', 'scratch', 'create-file'),
      completion: element(nameField),
    }),
    s('cancel-file', lessonText('treeCreate', 'cancelFileTitle'), lessonText('treeCreate', 'cancelFileDescription'), cancelDialog, {
      prepare: treeInput('empty-folder', 'scratch', 'create-file'),
      completion: treeClosed('empty-folder'),
    }),
    s('reopen-menu', lessonText('treeCreate', 'reopenMenuTitle'), lessonText('treeCreate', 'reopenMenuDescription'), scratch, {
      prepare: p('empty-folder'),
      gesture: 'contextmenu',
      completion: element(a('create-file')),
    }),
    s('reopen-file', lessonText('treeCreate', 'reopenFileTitle'), lessonText('treeCreate', 'reopenFileDescription'), a('create-file'), {
      prepare: treeContext('empty-folder', 'scratch', 'create-file'),
      completion: element(nameField),
    }),
    s('file-name', lessonText('treeCreate', 'fileNameTitle'), lessonText('treeCreate', 'fileNameDescription'), nameField, {
      prepare: treeInput('empty-folder', 'scratch', 'create-file'),
      completion: named('notes.md'),
    }),
    s('create-file', lessonText('treeCreate', 'createFileTitle'), lessonText('treeCreate', 'createFileDescription'), confirmDialog, {
      prepare: treeInput('empty-folder', 'scratch', 'create-file', 'notes.md'),
      completion: treeClosed('new-empty'),
    }),
    s('expand', lessonText('treeCreate', 'expandTitle'), lessonText('treeCreate', 'expandDescription'), scratch, {
      prepare: p('new-empty'),
      completion: element(row(paths.created)),
    }),
    s('open', lessonText('treeCreate', 'openTitle'), lessonText('treeCreate', 'openDescription'), row(paths.created), {
      prepare: treePrepare('new-empty', [{ expand: scratch }]),
      completion: element(`${treeViewer(paths.created)} ${editor}`),
    }),
    s('write', lessonText('treeCreate', 'writeTitle'), lessonText('treeCreate', 'writeDescription'), editor, {
      prepare: treeFile('new-empty', paths.created),
      completion: treeValue(content('created')),
    }),
    s('save', lessonText('treeCreate', 'saveTitle'), lessonText('treeCreate', 'saveDescription'), c('save-file'), {
      prepare: treeFile('new-empty', paths.created, 'created'),
      completion: treeAll(state('new-saved'), element(`${treeViewer(paths.created)}[data-dirty="false"]`)),
    }),
    s('close', lessonText('treeCreate', 'closeTitle'), lessonText('treeCreate', 'closeDescription'), c('close-file'), {
      prepare: treeFile('new-saved', paths.created),
      completion: { kind: 'absent', selector: treeViewer(paths.created) },
    }),
    s('open-staging', lessonText('treeCreate', 'openStagingTitle'), lessonText('treeCreate', 'openStagingDescription'), c('open-staging'), {
      prepare: p('new-saved'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('result', lessonText('treeCreate', 'resultTitle'), lessonText('treeCreate', 'resultDescription'), c('untracked-files'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('new-saved'),
    }),
    s('finish', lessonText('treeCreate', 'finishTitle'), lessonText('treeCreate', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('new-saved'),
    }),
  ].flatMap(withTextViewSteps({ open: 'scratch/notes.md' })),
};
