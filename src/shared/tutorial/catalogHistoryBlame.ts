import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import {
  commitInspectorClosed,
  historyStep as s,
  historyRecipeFromTree as seed,
  historyTreeRecipe as tree,
  historyContent as content,
  historyEntry as entry,
  blameLine as line,
  commitPanel as panel,
  commitFile as file,
  historyViewer as viewer,
  fileTab as tab,
  fileRow as row,
  editor,
  c,
  element,
} from './historyLessonHelpers';
export const TUTORIAL_HISTORY_BLAME: TutorialChapter = {
  id: 'history-blame',
  section: 'repo',
  title: lessonText('historyBlame', 'historyBlameTitle'),
  description: lessonText('historyBlame', 'historyBlameDescription'),
  question: lessonText('historyBlame', 'historyBlameQuestion'),
  keywords: tutorialKeywords(lessonText('historyBlame', 'historyBlameKeywords')),
  steps: [
    s('overview', lessonText('historyBlame', 'overviewTitle'), lessonText('historyBlame', 'overviewDescription'), c('open-files'), {
      continue: false,
      prepare: seed(),
    }),
    s('open-tree', lessonText('historyBlame', 'openTreeTitle'), lessonText('historyBlame', 'openTreeDescription'), c('open-files'), {
      prepare: seed(),
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('open-file', lessonText('historyBlame', 'openFileTitle'), lessonText('historyBlame', 'openFileDescription'), row(), {
      prepare: tree(),
      completion: element(viewer()),
    }),
    s('blame', lessonText('historyBlame', 'blameTitle'), lessonText('historyBlame', 'blameDescription'), tab('blame'), {
      prepare: seed({ file: 'README.md', tab: 'text' }),
      completion: element(line(4, 4)),
    }),
    s(
      'line-number',
      lessonText('historyBlame', 'lineNumberTitle'),
      lessonText('historyBlame', 'lineNumberDescription'),
      `${line(1, 1)} .file-blame-line__number`,
      { prepare: seed({ file: 'README.md', tab: 'blame' }) },
    ),
    s(
      'origin-hash',
      lessonText('historyBlame', 'originHashTitle'),
      lessonText('historyBlame', 'originHashDescription'),
      `${line(1, 1)} .file-blame-line__commit`,
      { prepare: seed({ file: 'README.md', tab: 'blame' }) },
    ),
    s(
      'line-content',
      lessonText('historyBlame', 'lineContentTitle'),
      lessonText('historyBlame', 'lineContentDescription'),
      `${line(3, 4)} .file-blame-line__content`,
      { prepare: seed({ file: 'README.md', tab: 'blame' }) },
    ),
    s('blank-line', lessonText('historyBlame', 'blankLineTitle'), lessonText('historyBlame', 'blankLineDescription'), line(2, 2), {
      prepare: seed({ file: 'README.md', tab: 'blame' }),
    }),
    s('new-lines', lessonText('historyBlame', 'newLinesTitle'), lessonText('historyBlame', 'newLinesDescription'), line(4, 4), {
      prepare: seed({ file: 'README.md', tab: 'blame' }),
    }),
    s(
      'open-origin',
      lessonText('historyBlame', 'openOriginTitle'),
      lessonText('historyBlame', 'openOriginDescription'),
      `${line(1, 1)} .file-blame-line__commit`,
      { prepare: seed({ file: 'README.md', tab: 'blame' }), completion: element(`${panel(1)} ${file()}`) },
    ),
    s('open-origin-file', lessonText('historyBlame', 'openOriginFileTitle'), lessonText('historyBlame', 'openOriginFileDescription'), `${panel(1)} ${file()}`, {
      prepare: seed({ commit: 1 }),
      completion: element(`${viewer(1)} .file-viewer-diff .add .diff-code`),
    }),
    s('origin-text', lessonText('historyBlame', 'originTextTitle'), lessonText('historyBlame', 'originTextDescription'), tab('text'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'diff' }),
      completion: element(`${viewer(1)}[data-tab="text"] .cm-content`),
    }),
    s('close-origin', lessonText('historyBlame', 'closeOriginTitle'), lessonText('historyBlame', 'closeOriginDescription'), c('close-inspector'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'text' }),
      completion: commitInspectorClosed,
    }),
    s('working-file', lessonText('historyBlame', 'workingFileTitle'), lessonText('historyBlame', 'workingFileDescription'), row(), {
      prepare: tree(),
      completion: element(viewer()),
    }),
    s('edit', lessonText('historyBlame', 'editTitle'), lessonText('historyBlame', 'editDescription'), editor, {
      prepare: seed({ file: 'README.md', tab: 'text' }),
      completion: { kind: 'value', selector: editor, value: content('work') },
    }),
    s('save', lessonText('historyBlame', 'saveTitle'), lessonText('historyBlame', 'saveDescription'), c('save-file'), {
      prepare: seed({ file: 'README.md', tab: 'text', draft: 'work' }),
      completion: {
        kind: 'all',
        conditions: [
          element(`${viewer()}[data-dirty="false"]`),
          {
            kind: 'working-tree',
            staged: [],
            unstaged: ['README.md'],
            untracked: [],
            content: [
              { path: 'README.md', source: 'worktree', value: content('work') },
              { path: 'README.md', source: 'head', value: content('latest') },
            ],
          },
        ],
      },
    }),
    s('working-blame', lessonText('historyBlame', 'workingBlameTitle'), lessonText('historyBlame', 'workingBlameDescription'), tab('blame'), {
      prepare: seed({ file: 'README.md', tab: 'text', work: 'work' }),
      completion: element(line(3, 0)),
    }),
    s(
      'uncommitted',
      lessonText('historyBlame', 'uncommittedTitle'),
      lessonText('historyBlame', 'uncommittedDescription'),
      `${line(3, 0)} .file-blame-line__commit`,
      { prepare: seed({ file: 'README.md', tab: 'blame', work: 'work' }) },
    ),
    s('preserved-origin', lessonText('historyBlame', 'preservedOriginTitle'), lessonText('historyBlame', 'preservedOriginDescription'), line(4, 4), {
      prepare: seed({ file: 'README.md', tab: 'blame', work: 'work' }),
    }),
    s('history-after-save', lessonText('historyBlame', 'historyAfterSaveTitle'), lessonText('historyBlame', 'historyAfterSaveDescription'), tab('history'), {
      prepare: seed({ file: 'README.md', tab: 'blame', work: 'work' }),
      completion: element(entry(4)),
    }),
    s('close-file', lessonText('historyBlame', 'closeFileTitle'), lessonText('historyBlame', 'closeFileDescription'), c('close-file'), {
      prepare: seed({ file: 'README.md', tab: 'history', work: 'work' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('finish', lessonText('historyBlame', 'finishTitle'), lessonText('historyBlame', 'finishDescription'), '[data-tutorial="graph"]', { prepare: seed() }),
  ].flatMap(withTextViewSteps({ 'working-file': 'README.md' })),
};
