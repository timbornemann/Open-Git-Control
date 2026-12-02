import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  fileStep as s,
  fileControl as c,
  fileTab as tab,
  fileRecipe as seed,
  indexRecipe,
  fileViewer,
  editor,
  element,
  editorValue,
  fileState,
} from './fileLessonHelpers';
const staged = '[data-tutorial="staged-files"] [aria-label="README.md"]';
const working = '[data-tutorial="unstaged-files"] [aria-label="README.md"]';
const versions = seed('work', 'index', { click: [] });
const indexed = seed('work', 'index-edited', { click: [] });
const workText = seed('work', 'index-edited', { diff: { source: 'unstaged', path: 'README.md' }, click: [tab('text')] });

export const TUTORIAL_FILES_INDEX: TutorialChapter = {
  id: 'files-index',
  section: 'repo',
  title: lessonText('filesIndex', 'filesIndexTitle'),
  description: lessonText('filesIndex', 'filesIndexDescription'),
  question: lessonText('filesIndex', 'filesIndexQuestion'),
  keywords: tutorialKeywords(lessonText('filesIndex', 'filesIndexKeywords')),
  steps: [
    s('overview', lessonText('filesIndex', 'overviewTitle'), lessonText('filesIndex', 'overviewDescription'), staged, {
      continue: false,
      openView: undefined,
      inspector: 'staging',
      prepare: versions,
    }),
    s('open-index', lessonText('filesIndex', 'openIndexTitle'), lessonText('filesIndex', 'openIndexDescription'), staged, {
      openView: undefined,
      inspector: 'staging',
      prepare: versions,
      completion: element(`${fileViewer}[data-source="staged"][data-tab="diff"]`),
    }),
    s('source', lessonText('filesIndex', 'sourceTitle'), lessonText('filesIndex', 'sourceDescription'), c('file-source'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: { ...versions, diff: { source: 'staged', path: 'README.md' } },
    }),
    s('open-text', lessonText('filesIndex', 'openTextTitle'), lessonText('filesIndex', 'openTextDescription'), tab('text'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: { ...versions, diff: { source: 'staged', path: 'README.md' } },
      completion: element(`${fileViewer}[data-source="staged"][data-tab="text"] ${editor}`),
    }),
    s('index-text', lessonText('filesIndex', 'indexTextTitle'), lessonText('filesIndex', 'indexTextDescription'), editor, {
      openView: 'diff',
      inspector: 'staging',
      prepare: indexRecipe(),
    }),
    s('edit-index', lessonText('filesIndex', 'editIndexTitle'), lessonText('filesIndex', 'editIndexDescription'), editor, {
      openView: 'diff',
      inspector: 'staging',
      prepare: indexRecipe(),
      completion: editorValue('index-edited'),
    }),
    s('save-target', lessonText('filesIndex', 'saveTargetTitle'), lessonText('filesIndex', 'saveTargetDescription'), c('save-file'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: indexRecipe('index-edited'),
    }),
    s('save-index', lessonText('filesIndex', 'saveIndexTitle'), lessonText('filesIndex', 'saveIndexDescription'), c('save-file'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: indexRecipe('index-edited'),
      completion: fileState('work', 'index-edited'),
    }),
    s('index-saved', lessonText('filesIndex', 'indexSavedTitle'), lessonText('filesIndex', 'indexSavedDescription'), `${fileViewer}[data-dirty="false"]`, {
      openView: 'diff',
      inspector: 'staging',
      prepare: { ...indexed, diff: { source: 'staged', path: 'README.md' }, click: [tab('text')] },
    }),
    s('close-index', lessonText('filesIndex', 'closeIndexTitle'), lessonText('filesIndex', 'closeIndexDescription'), c('close-file'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: { ...indexed, diff: { source: 'staged', path: 'README.md' }, click: [tab('text')] },
      completion: { kind: 'absent', selector: fileViewer },
    }),
    s('open-working', lessonText('filesIndex', 'openWorkingTitle'), lessonText('filesIndex', 'openWorkingDescription'), working, {
      openView: undefined,
      inspector: 'staging',
      prepare: indexed,
      completion: element(`${fileViewer}[data-source="unstaged"][data-tab="diff"]`),
    }),
    s('working-text', lessonText('filesIndex', 'workingTextTitle'), lessonText('filesIndex', 'workingTextDescription'), tab('text'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: { ...indexed, diff: { source: 'unstaged', path: 'README.md' } },
      completion: element(`${fileViewer}[data-source="unstaged"][data-tab="text"] ${editor}`),
    }),
    s('working-preserved', lessonText('filesIndex', 'workingPreservedTitle'), lessonText('filesIndex', 'workingPreservedDescription'), editor, {
      openView: 'diff',
      inspector: 'staging',
      prepare: workText,
    }),
    s('close-working', lessonText('filesIndex', 'closeWorkingTitle'), lessonText('filesIndex', 'closeWorkingDescription'), c('close-file'), {
      openView: 'diff',
      inspector: 'staging',
      prepare: workText,
      completion: { kind: 'absent', selector: fileViewer },
    }),
    s('finish', lessonText('filesIndex', 'finishTitle'), lessonText('filesIndex', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: indexed,
    }),
  ],
};
