import { expectedUiText } from './expectedUiText';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  treeStep as s,
  treeAction as a,
  treeContext,
  treeContextStep,
  treeInput,
  treePrepare,
  treeAll,
  treeClosed,
  named,
  nameField,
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
const collision = expectedUiText('ui', 'workingDirectoryTree.aFileOrFolderWithThatName');
export const TUTORIAL_TREE_RENAME: TutorialChapter = {
  id: 'tree-rename',
  section: 'repo',
  title: lessonText('treeRename', 'treeRenameTitle'),
  description: lessonText('treeRename', 'treeRenameDescription'),
  question: lessonText('treeRename', 'treeRenameQuestion'),
  keywords: tutorialKeywords(lessonText('treeRename', 'treeRenameKeywords')),
  steps: [
    s('overview', lessonText('treeRename', 'overviewTitle'), lessonText('treeRename', 'overviewDescription'), row('practice'), { continue: false }),
    s('expand', lessonText('treeRename', 'expandTitle'), lessonText('treeRename', 'expandDescription'), row('practice'), {
      completion: element(row(paths.note)),
    }),
    treeContextStep('file-menu', paths.note, 'base'),
    s('rename-action', lessonText('treeRename', 'renameActionTitle'), lessonText('treeRename', 'renameActionDescription'), a('rename'), {
      prepare: treeContext('base', paths.note),
      completion: element(nameField),
    }),
    s('name-explained', lessonText('treeRename', 'nameExplainedTitle'), lessonText('treeRename', 'nameExplainedDescription'), dialog, {
      prepare: treeInput('base', paths.note, 'rename'),
    }),
    s('cancel', lessonText('treeRename', 'cancelTitle'), lessonText('treeRename', 'cancelDescription'), cancelDialog, {
      prepare: treeInput('base', paths.note, 'rename'),
      completion: treeClosed('base'),
    }),
    treeContextStep('collision-menu', paths.note, 'base'),
    s('collision-action', lessonText('treeRename', 'collisionActionTitle'), lessonText('treeRename', 'collisionActionDescription'), a('rename'), {
      prepare: treeContext('base', paths.note),
      completion: element(nameField),
    }),
    s('collision-name', lessonText('treeRename', 'collisionNameTitle'), lessonText('treeRename', 'collisionNameDescription'), nameField, {
      prepare: treeInput('base', paths.note, 'rename'),
      completion: named('other.md'),
    }),
    s('collision-submit', lessonText('treeRename', 'collisionSubmitTitle'), lessonText('treeRename', 'collisionSubmitDescription'), confirmDialog, {
      prepare: treeInput('base', paths.note, 'rename', 'other.md'),
      completion: treeAll(state('base'), { kind: 'feedback', trigger: confirmDialog, message: collision, error: true }),
    }),
    treeContextStep('valid-menu', paths.note, 'base'),
    s('valid-action', lessonText('treeRename', 'validActionTitle'), lessonText('treeRename', 'validActionDescription'), a('rename'), {
      prepare: treeContext('base', paths.note),
      completion: element(nameField),
    }),
    s('file-name', lessonText('treeRename', 'fileNameTitle'), lessonText('treeRename', 'fileNameDescription'), nameField, {
      prepare: treeInput('base', paths.note, 'rename'),
      completion: named('updated.md'),
    }),
    s('rename-file', lessonText('treeRename', 'renameFileTitle'), lessonText('treeRename', 'renameFileDescription'), confirmDialog, {
      prepare: treeInput('base', paths.note, 'rename', 'updated.md'),
      completion: treeClosed('renamed-file'),
    }),
    s('file-result', lessonText('treeRename', 'fileResultTitle'), lessonText('treeRename', 'fileResultDescription'), row(paths.renamed), {
      prepare: treePrepare('renamed-file', [{ expand: row('practice') }]),
    }),
    treeContextStep('folder-menu', 'practice', 'renamed-file'),
    s('folder-action', lessonText('treeRename', 'folderActionTitle'), lessonText('treeRename', 'folderActionDescription'), a('rename'), {
      prepare: treeContext('renamed-file', 'practice'),
      completion: element(nameField),
    }),
    s('folder-name', lessonText('treeRename', 'folderNameTitle'), lessonText('treeRename', 'folderNameDescription'), nameField, {
      prepare: treeInput('renamed-file', 'practice', 'rename'),
      completion: named('workbench'),
    }),
    s('rename-folder', lessonText('treeRename', 'renameFolderTitle'), lessonText('treeRename', 'renameFolderDescription'), confirmDialog, {
      prepare: treeInput('renamed-file', 'practice', 'rename', 'workbench'),
      completion: treeAll(element(row('workbench')), treeClosed('renamed-folder')),
    }),
    s('expand-result', lessonText('treeRename', 'expandResultTitle'), lessonText('treeRename', 'expandResultDescription'), row('workbench'), {
      prepare: p('renamed-folder'),
      completion: treeAll(element(row('workbench/updated.md')), element(row('workbench/other.md'))),
    }),
    s('open-staging', lessonText('treeRename', 'openStagingTitle'), lessonText('treeRename', 'openStagingDescription'), c('open-staging'), {
      prepare: p('renamed-folder'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('treeRename', 'finishTitle'), lessonText('treeRename', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('renamed-folder'),
    }),
  ],
};
