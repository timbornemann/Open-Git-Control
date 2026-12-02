import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  fileStep as s,
  fileControl as c,
  fileRow as row,
  fileTab as tab,
  fileRecipe as seed,
  draftRecipe as draft,
  fileViewer,
  editor,
  dialog,
  cancelDialog,
  confirmDialog,
  element,
  editorValue,
  fileState,
} from './fileLessonHelpers';
const closeDraft = draft('draft');
const closeDialog = { ...closeDraft, submit: `${fileViewer}[data-dirty="true"] ${c('close-file')}`, ready: dialog };
const diffDialog = { ...closeDraft, submit: `${fileViewer}[data-dirty="true"] [data-file-tab="diff"]`, ready: dialog };
const gone = { kind: 'absent' as const, selector: fileViewer };

export const TUTORIAL_FILES_DRAFTS: TutorialChapter = {
  id: 'files-drafts',
  section: 'repo',
  title: lessonText('filesDrafts', 'filesDraftsTitle'),
  description: lessonText('filesDrafts', 'filesDraftsDescription'),
  question: lessonText('filesDrafts', 'filesDraftsQuestion'),
  keywords: tutorialKeywords(lessonText('filesDrafts', 'filesDraftsKeywords')),
  steps: [
    s('overview', lessonText('filesDrafts', 'overviewTitle'), lessonText('filesDrafts', 'overviewDescription'), row(), { continue: false }),
    s('open-editor', lessonText('filesDrafts', 'openEditorTitle'), lessonText('filesDrafts', 'openEditorDescription'), row(), {
      completion: element(`${fileViewer}[data-tab="text"] ${editor}`),
    }),
    s('edit-draft', lessonText('filesDrafts', 'editDraftTitle'), lessonText('filesDrafts', 'editDraftDescription'), editor, {
      prepare: seed(),
      completion: editorValue('draft'),
    }),
    s('unsaved', lessonText('filesDrafts', 'unsavedTitle'), lessonText('filesDrafts', 'unsavedDescription'), '.file-viewer-title', { prepare: closeDraft }),
    s('request-close', lessonText('filesDrafts', 'requestCloseTitle'), lessonText('filesDrafts', 'requestCloseDescription'), c('close-file'), {
      prepare: closeDraft,
      completion: element(dialog),
    }),
    s('choices', lessonText('filesDrafts', 'choicesTitle'), lessonText('filesDrafts', 'choicesDescription'), dialog, { prepare: closeDialog }),
    s('cancel', lessonText('filesDrafts', 'cancelTitle'), lessonText('filesDrafts', 'cancelDescription'), cancelDialog, {
      prepare: closeDialog,
      completion: { kind: 'absent', selector: dialog },
    }),
    s('preserved', lessonText('filesDrafts', 'preservedTitle'), lessonText('filesDrafts', 'preservedDescription'), `${fileViewer}[data-dirty="true"]`, {
      prepare: closeDraft,
    }),
    s('request-diff', lessonText('filesDrafts', 'requestDiffTitle'), lessonText('filesDrafts', 'requestDiffDescription'), tab('diff'), {
      prepare: closeDraft,
      completion: element(dialog),
    }),
    s('diff-choices', lessonText('filesDrafts', 'diffChoicesTitle'), lessonText('filesDrafts', 'diffChoicesDescription'), dialog, { prepare: diffDialog }),
    s('cancel-diff', lessonText('filesDrafts', 'cancelDiffTitle'), lessonText('filesDrafts', 'cancelDiffDescription'), cancelDialog, {
      prepare: diffDialog,
      completion: { kind: 'absent', selector: dialog },
    }),
    s('close-again', lessonText('filesDrafts', 'closeAgainTitle'), lessonText('filesDrafts', 'closeAgainDescription'), c('close-file'), {
      prepare: closeDraft,
      completion: element(dialog),
    }),
    s('discard-draft', lessonText('filesDrafts', 'discardDraftTitle'), lessonText('filesDrafts', 'discardDraftDescription'), confirmDialog, {
      prepare: closeDialog,
      completion: { kind: 'all', conditions: [fileState('head'), gone] },
    }),
    s('discard-result', lessonText('filesDrafts', 'discardResultTitle'), lessonText('filesDrafts', 'discardResultDescription'), row()),
    s('reopen', lessonText('filesDrafts', 'reopenTitle'), lessonText('filesDrafts', 'reopenDescription'), row(), {
      completion: element(`${fileViewer}[data-tab="text"] ${editor}`),
    }),
    s('edit-for-save', lessonText('filesDrafts', 'editForSaveTitle'), lessonText('filesDrafts', 'editForSaveDescription'), editor, {
      prepare: seed(),
      completion: editorValue('edited'),
    }),
    s('request-save-close', lessonText('filesDrafts', 'requestSaveCloseTitle'), lessonText('filesDrafts', 'requestSaveCloseDescription'), c('close-file'), {
      prepare: draft('edited'),
      completion: element(dialog),
    }),
    s(
      'save-continue',
      lessonText('filesDrafts', 'saveContinueTitle'),
      lessonText('filesDrafts', 'saveContinueDescription'),
      '[data-dialog-action="secondary"]',
      {
        prepare: { ...draft('edited'), submit: `${fileViewer}[data-dirty="true"] ${c('close-file')}`, ready: dialog },
        completion: { kind: 'all', conditions: [fileState('edited'), gone] },
      },
    ),
    s('saved-result', lessonText('filesDrafts', 'savedResultTitle'), lessonText('filesDrafts', 'savedResultDescription'), row(), {
      prepare: seed('edited', 'head', { click: [] }),
    }),
    s('finish', lessonText('filesDrafts', 'finishTitle'), lessonText('filesDrafts', 'finishDescription'), c('open-files'), {
      prepare: seed('edited', 'head', { click: [] }),
    }),
  ].flatMap(withTextViewSteps({ 'open-editor': 'README.md', reopen: 'README.md' })),
};
