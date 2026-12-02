import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  fileStep as s,
  fileControl as c,
  fileRow as row,
  fileRecipe as seed,
  draftRecipe as draft,
  fileViewer,
  editor,
  element,
  editorValue,
  fileState,
} from './fileLessonHelpers';

export const TUTORIAL_FILES_EDIT: TutorialChapter = {
  id: 'files-edit',
  section: 'repo',
  title: lessonText('filesEdit', 'filesEditTitle'),
  description: lessonText('filesEdit', 'filesEditDescription'),
  question: lessonText('filesEdit', 'filesEditQuestion'),
  keywords: tutorialKeywords(lessonText('filesEdit', 'filesEditKeywords')),
  steps: [
    s('overview', lessonText('filesEdit', 'overviewTitle'), lessonText('filesEdit', 'overviewDescription'), row(), { continue: false }),
    s('open-editor', lessonText('filesEdit', 'openEditorTitle'), lessonText('filesEdit', 'openEditorDescription'), row(), {
      completion: element(`${fileViewer}[data-tab="text"] ${editor}`),
    }),
    s('source', lessonText('filesEdit', 'sourceTitle'), lessonText('filesEdit', 'sourceDescription'), c('file-source'), { prepare: seed() }),
    s('edit-purpose', lessonText('filesEdit', 'editPurposeTitle'), lessonText('filesEdit', 'editPurposeDescription'), editor, { prepare: seed() }),
    s('edit', lessonText('filesEdit', 'editTitle'), lessonText('filesEdit', 'editDescription'), editor, { prepare: seed(), completion: editorValue('edited') }),
    s('unsaved', lessonText('filesEdit', 'unsavedTitle'), lessonText('filesEdit', 'unsavedDescription'), '.file-viewer-title', { prepare: draft('edited') }),
    s('save-purpose', lessonText('filesEdit', 'savePurposeTitle'), lessonText('filesEdit', 'savePurposeDescription'), c('save-file'), {
      prepare: draft('edited'),
    }),
    s('save', lessonText('filesEdit', 'saveTitle'), lessonText('filesEdit', 'saveDescription'), c('save-file'), {
      prepare: draft('edited'),
      completion: fileState('edited'),
    }),
    s('saved', lessonText('filesEdit', 'savedTitle'), lessonText('filesEdit', 'savedDescription'), `${fileViewer}[data-dirty="false"]`, {
      prepare: seed('edited'),
    }),
    s('second-edit', lessonText('filesEdit', 'secondEditTitle'), lessonText('filesEdit', 'secondEditDescription'), editor, {
      prepare: seed('edited'),
      completion: editorValue('draft'),
    }),
    s('shortcut-purpose', lessonText('filesEdit', 'shortcutPurposeTitle'), lessonText('filesEdit', 'shortcutPurposeDescription'), c('save-file'), {
      prepare: draft('draft', 'edited'),
    }),
    s('save-shortcut', lessonText('filesEdit', 'saveShortcutTitle'), lessonText('filesEdit', 'saveShortcutDescription'), editor, {
      prepare: draft('draft', 'edited'),
      completion: fileState('draft'),
    }),
    s('saved-again', lessonText('filesEdit', 'savedAgainTitle'), lessonText('filesEdit', 'savedAgainDescription'), `${fileViewer}[data-dirty="false"]`, {
      prepare: seed('draft'),
    }),
    s('status', lessonText('filesEdit', 'statusTitle'), lessonText('filesEdit', 'statusDescription'), '.working-file-viewer__status', {
      prepare: seed('draft'),
    }),
    s('close', lessonText('filesEdit', 'closeTitle'), lessonText('filesEdit', 'closeDescription'), c('close-file'), {
      prepare: seed('draft'),
      completion: { kind: 'absent', selector: fileViewer },
    }),
    s('open-staging', lessonText('filesEdit', 'openStagingTitle'), lessonText('filesEdit', 'openStagingDescription'), c('open-staging'), {
      prepare: seed('draft', 'head', { click: [] }),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s(
      'result',
      lessonText('filesEdit', 'resultTitle'),
      lessonText('filesEdit', 'resultDescription'),
      '[data-tutorial="unstaged-files"] [aria-label="README.md"]',
      { openView: undefined, inspector: 'staging', prepare: seed('draft', 'head', { click: [] }) },
    ),
    s('finish', lessonText('filesEdit', 'finishTitle'), lessonText('filesEdit', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: seed('draft', 'head', { click: [] }),
    }),
  ].flatMap(withTextViewSteps({ 'open-editor': 'README.md' })),
};
