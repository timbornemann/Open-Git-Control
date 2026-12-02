import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  treeStep as s,
  treeAction as a,
  treeContext,
  treeContextStep,
  treeDeleteDialog,
  treePrepare,
  treeClosed,
  c,
  row,
  element,
  p,
  paths,
  dialog,
  confirmDialog,
  cancelDialog,
} from './treeLessonHelpers';
export const TUTORIAL_TREE_DELETE: TutorialChapter = {
  id: 'tree-delete',
  section: 'repo',
  title: lessonText('treeDelete', 'treeDeleteTitle'),
  description: lessonText('treeDelete', 'treeDeleteDescription'),
  question: lessonText('treeDelete', 'treeDeleteQuestion'),
  keywords: tutorialKeywords(lessonText('treeDelete', 'treeDeleteKeywords')),
  steps: [
    s('overview', lessonText('treeDelete', 'overviewTitle'), lessonText('treeDelete', 'overviewDescription'), row('practice'), { continue: false }),
    s('expand', lessonText('treeDelete', 'expandTitle'), lessonText('treeDelete', 'expandDescription'), row('practice'), {
      completion: element(row(paths.note)),
    }),
    treeContextStep('file-menu', paths.note, 'base', 'delete'),
    s('delete-action', lessonText('treeDelete', 'deleteActionTitle'), lessonText('treeDelete', 'deleteActionDescription'), a('delete'), {
      prepare: treeContext('base', paths.note, 'delete'),
      completion: element(confirmDialog),
    }),
    s('file-warning', lessonText('treeDelete', 'fileWarningTitle'), lessonText('treeDelete', 'fileWarningDescription'), dialog, {
      prepare: treeDeleteDialog('base', paths.note),
    }),
    s('cancel', lessonText('treeDelete', 'cancelTitle'), lessonText('treeDelete', 'cancelDescription'), cancelDialog, {
      prepare: treeDeleteDialog('base', paths.note),
      completion: treeClosed('base'),
    }),
    treeContextStep('repeat-menu', paths.note, 'base', 'delete'),
    s('repeat-delete', lessonText('treeDelete', 'repeatDeleteTitle'), lessonText('treeDelete', 'repeatDeleteDescription'), a('delete'), {
      prepare: treeContext('base', paths.note, 'delete'),
      completion: element(confirmDialog),
    }),
    s('delete-file', lessonText('treeDelete', 'deleteFileTitle'), lessonText('treeDelete', 'deleteFileDescription'), confirmDialog, {
      prepare: treeDeleteDialog('base', paths.note),
      completion: treeClosed('deleted-file'),
    }),
    s('file-result', lessonText('treeDelete', 'fileResultTitle'), lessonText('treeDelete', 'fileResultDescription'), row(paths.other), {
      prepare: treePrepare('deleted-file', [{ expand: row('practice') }]),
    }),
    treeContextStep('folder-menu', 'practice', 'deleted-file', 'delete'),
    s('folder-action', lessonText('treeDelete', 'folderActionTitle'), lessonText('treeDelete', 'folderActionDescription'), a('delete'), {
      prepare: treeContext('deleted-file', 'practice', 'delete'),
      completion: element(confirmDialog),
    }),
    s('folder-warning', lessonText('treeDelete', 'folderWarningTitle'), lessonText('treeDelete', 'folderWarningDescription'), dialog, {
      prepare: treeDeleteDialog('deleted-file', 'practice'),
    }),
    s('delete-folder', lessonText('treeDelete', 'deleteFolderTitle'), lessonText('treeDelete', 'deleteFolderDescription'), confirmDialog, {
      prepare: treeDeleteDialog('deleted-file', 'practice'),
      completion: treeClosed('deleted-folder'),
    }),
    s('folder-result', lessonText('treeDelete', 'folderResultTitle'), lessonText('treeDelete', 'folderResultDescription'), row('archive'), {
      prepare: p('deleted-folder'),
    }),
    s('open-staging', lessonText('treeDelete', 'openStagingTitle'), lessonText('treeDelete', 'openStagingDescription'), c('open-staging'), {
      prepare: p('deleted-folder'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('git-result', lessonText('treeDelete', 'gitResultTitle'), lessonText('treeDelete', 'gitResultDescription'), c('unstaged-files'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('deleted-folder'),
    }),
    s('finish', lessonText('treeDelete', 'finishTitle'), lessonText('treeDelete', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('deleted-folder'),
    }),
  ],
};
