import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  scopeStep as s,
  scopeRecipe as seed,
  stagingControl as c,
  stagingRow as row,
  dialog,
  confirmDialog,
  cancelDialog,
  modifiedScopeFiles,
  tree,
  element,
} from './stagingLessonHelpers';
const file = row('untracked', 'notes.txt');
const remove = `${file} ${c('delete-untracked-file')}`;
export const TUTORIAL_STAGING_DELETE: TutorialChapter = {
  id: 'staging-delete',
  section: 'repo',
  title: lessonText('stagingDelete', 'stagingDeleteTitle'),
  description: lessonText('stagingDelete', 'stagingDeleteDescription'),
  question: lessonText('stagingDelete', 'stagingDeleteQuestion'),
  keywords: tutorialKeywords(lessonText('stagingDelete', 'stagingDeleteKeywords')),
  steps: [
    s('overview', lessonText('stagingDelete', 'overviewTitle'), lessonText('stagingDelete', 'overviewDescription'), file, { continue: false }),
    s('button', lessonText('stagingDelete', 'buttonTitle'), lessonText('stagingDelete', 'buttonDescription'), remove),
    s('open-delete', lessonText('stagingDelete', 'openDeleteTitle'), lessonText('stagingDelete', 'openDeleteDescription'), remove, {
      completion: element(dialog),
    }),
    s('warning', lessonText('stagingDelete', 'warningTitle'), lessonText('stagingDelete', 'warningDescription'), dialog, { prepare: seed({ submit: remove }) }),
    s('cancel-delete', lessonText('stagingDelete', 'cancelDeleteTitle'), lessonText('stagingDelete', 'cancelDeleteDescription'), cancelDialog, {
      prepare: seed({ submit: remove }),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('preserved', lessonText('stagingDelete', 'preservedTitle'), lessonText('stagingDelete', 'preservedDescription'), file),
    s('reopen-delete', lessonText('stagingDelete', 'reopenDeleteTitle'), lessonText('stagingDelete', 'reopenDeleteDescription'), remove, {
      completion: element(dialog),
    }),
    s('confirm-delete', lessonText('stagingDelete', 'confirmDeleteTitle'), lessonText('stagingDelete', 'confirmDeleteDescription'), confirmDialog, {
      prepare: seed({ submit: remove }),
      completion: tree(['src/app.ts'], modifiedScopeFiles, ['docs/ideas.md'], { absent: ['notes.txt'] }),
    }),
    s('result', lessonText('stagingDelete', 'resultTitle'), lessonText('stagingDelete', 'resultDescription'), row('untracked', 'docs/ideas.md'), {
      prepare: seed({ deleted: ['notes.txt'] }),
    }),
    s('finish', lessonText('stagingDelete', 'finishTitle'), lessonText('stagingDelete', 'finishDescription'), undefined, {
      prepare: seed({ deleted: ['notes.txt'] }),
    }),
  ],
};
