import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchControl as c, branchElement as element } from './branchLessonHelpers';
import { stagingRow, tree } from './stagingLessonHelpers';
import { graphRow, historyViewer as viewer } from './historyLessonHelpers';
import { stashStep as s, ordinaryEntry as entry, ordinaryAction as action, ordinaryFile as file, emptyStashes } from './stashLessonHelpers';
import { stashFilesRecipe as seed } from './stashFilesHelpers';
const tracked = tree(['README.md'], [], [], {
  absent: ['notes.txt'],
  content: [
    { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'work' } },
    { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
  ],
});
const both = tree(['README.md', 'notes.txt'], [], [], {
  content: [
    { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'work' } },
    { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
    { path: 'notes.txt', source: 'index', value: { example: 'tree-files', version: 'note' } },
    { path: 'notes.txt', source: 'worktree', value: { example: 'tree-files', version: 'note' } },
  ],
});
export const TUTORIAL_STASH_FILES: TutorialChapter = {
  id: 'stash-files',
  section: 'repo',
  title: lessonText('stashFiles', 'stashFilesTitle'),
  description: lessonText('stashFiles', 'stashFilesDescription'),
  question: lessonText('stashFiles', 'stashFilesQuestion'),
  keywords: tutorialKeywords(lessonText('stashFiles', 'stashFilesKeywords')),
  steps: [
    s('overview', lessonText('stashFiles', 'overviewTitle'), lessonText('stashFiles', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed(),
    }),
    s('open-list', lessonText('stashFiles', 'openListTitle'), lessonText('stashFiles', 'openListDescription'), action('files'), {
      prepare: seed(),
      completion: element(file('README.md')),
    }),
    s('scope', lessonText('stashFiles', 'scopeTitle'), lessonText('stashFiles', 'scopeDescription'), entry + ' .stash-file-list', { prepare: seed('files') }),
    s('before-tracked', lessonText('stashFiles', 'beforeTrackedTitle'), lessonText('stashFiles', 'beforeTrackedDescription'), file('README.md') + ' button', {
      prepare: seed('files'),
    }),
    s('apply-tracked', lessonText('stashFiles', 'applyTrackedTitle'), lessonText('stashFiles', 'applyTrackedDescription'), file('README.md') + ' button', {
      prepare: seed('files'),
      completion: tracked,
    }),
    s('tracked-result', lessonText('stashFiles', 'trackedResultTitle'), lessonText('stashFiles', 'trackedResultDescription'), c('staged-files'), {
      prepare: seed('tracked'),
    }),
    s('open-diff', lessonText('stashFiles', 'openDiffTitle'), lessonText('stashFiles', 'openDiffDescription'), stagingRow('staged', 'README.md'), {
      prepare: seed('tracked'),
      completion: element(viewer('staged')),
    }),
    s('read-diff', lessonText('stashFiles', 'readDiffTitle'), lessonText('stashFiles', 'readDiffDescription'), viewer('staged'), {
      prepare: seed('tracked', true),
    }),
    s('close-diff', lessonText('stashFiles', 'closeDiffTitle'), lessonText('stashFiles', 'closeDiffDescription'), c('close-file'), {
      prepare: seed('tracked', true),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('backup-kept', lessonText('stashFiles', 'backupKeptTitle'), lessonText('stashFiles', 'backupKeptDescription'), entry, { prepare: seed('tracked') }),
    s('open-again', lessonText('stashFiles', 'openAgainTitle'), lessonText('stashFiles', 'openAgainDescription'), action('files'), {
      prepare: seed('tracked'),
      completion: element(file('notes.txt')),
    }),
    s('before-new', lessonText('stashFiles', 'beforeNewTitle'), lessonText('stashFiles', 'beforeNewDescription'), file('notes.txt') + ' button', {
      prepare: seed('tracked-files'),
    }),
    s('apply-new', lessonText('stashFiles', 'applyNewTitle'), lessonText('stashFiles', 'applyNewDescription'), file('notes.txt') + ' button', {
      prepare: seed('tracked-files'),
      completion: both,
    }),
    s('both-staged', lessonText('stashFiles', 'bothStagedTitle'), lessonText('stashFiles', 'bothStagedDescription'), c('staged-files'), {
      prepare: seed('all'),
    }),
    s('still-kept', lessonText('stashFiles', 'stillKeptTitle'), lessonText('stashFiles', 'stillKeptDescription'), entry, { prepare: seed('all') }),
    s('drop', lessonText('stashFiles', 'dropTitle'), lessonText('stashFiles', 'dropDescription'), action('drop'), {
      prepare: seed('all'),
      completion: element(action('confirm-drop')),
    }),
    s('cancel-drop', lessonText('stashFiles', 'cancelDropTitle'), lessonText('stashFiles', 'cancelDropDescription'), action('cancel-drop'), {
      prepare: seed('drop-dialog'),
      completion: element(action('drop')),
    }),
    s('retry-drop', lessonText('stashFiles', 'retryDropTitle'), lessonText('stashFiles', 'retryDropDescription'), action('drop'), {
      prepare: seed('all'),
      completion: element(action('confirm-drop')),
    }),
    s('confirm-drop', lessonText('stashFiles', 'confirmDropTitle'), lessonText('stashFiles', 'confirmDropDescription'), action('confirm-drop'), {
      prepare: seed('drop-dialog'),
      completion: { kind: 'all', conditions: [element(emptyStashes), both] },
    }),
    s('history', lessonText('stashFiles', 'historyTitle'), lessonText('stashFiles', 'historyDescription'), graphRow(4), { prepare: seed('dropped') }),
    s('finish', lessonText('stashFiles', 'finishTitle'), lessonText('stashFiles', 'finishDescription'), c('staging'), { prepare: seed('dropped') }),
  ],
};
