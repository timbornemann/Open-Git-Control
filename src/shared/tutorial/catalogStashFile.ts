import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { branchControl as c, branchElement as element } from './branchLessonHelpers';
import { stagingRow, tree } from './stagingLessonHelpers';
import { historyViewer as viewer } from './historyLessonHelpers';
import {
  stashStep as s,
  ordinaryStashRecipe,
  ordinaryName,
  ordinaryEntry as entry,
  ordinaryAction as action,
  ordinaryFile as file,
  stashMessage,
  stashConfirm,
  stashCancel,
  emptyStashes,
  type StashStage,
} from './stashLessonHelpers';
const seed = (stage: StashStage = 'start', extra: { name?: TutorialText; stashes?: boolean; files?: boolean; diff?: 'unstaged' } = {}) =>
  ordinaryStashRecipe({ scope: 'file', stage, ...extra });
const name = ordinaryName('file');
const saved = tree([], [], ['notes.txt'], { content: [{ path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'latest' } }] });
const applied = tree([], ['README.md'], ['notes.txt'], {
  content: [
    { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'latest' } },
    { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
  ],
});
export const TUTORIAL_STASH_FILE: TutorialChapter = {
  id: 'stash-file',
  section: 'repo',
  title: lessonText('stashFile', 'stashFileTitle'),
  description: lessonText('stashFile', 'stashFileDescription'),
  question: lessonText('stashFile', 'stashFileQuestion'),
  keywords: tutorialKeywords(lessonText('stashFile', 'stashFileKeywords')),
  steps: [
    s('overview', lessonText('stashFile', 'overviewTitle'), lessonText('stashFile', 'overviewDescription'), c('staging'), { continue: false, prepare: seed() }),
    s('index', lessonText('stashFile', 'indexTitle'), lessonText('stashFile', 'indexDescription'), c('staged-files'), { prepare: seed() }),
    s('work', lessonText('stashFile', 'workTitle'), lessonText('stashFile', 'workDescription'), stagingRow('unstaged', 'README.md'), { prepare: seed() }),
    s('notes', lessonText('stashFile', 'notesTitle'), lessonText('stashFile', 'notesDescription'), c('untracked-files'), { prepare: seed() }),
    s('menu', lessonText('stashFile', 'menuTitle'), lessonText('stashFile', 'menuDescription'), stagingRow('unstaged', 'README.md'), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(c('stash-file')),
    }),
    s('scope', lessonText('stashFile', 'scopeTitle'), lessonText('stashFile', 'scopeDescription'), c('stash-file'), { prepare: seed('menu') }),
    s('open', lessonText('stashFile', 'openTitle'), lessonText('stashFile', 'openDescription'), c('stash-file'), {
      prepare: seed('menu'),
      completion: element(stashMessage),
    }),
    s('optional', lessonText('stashFile', 'optionalTitle'), lessonText('stashFile', 'optionalDescription'), stashMessage, { prepare: seed('dialog') }),
    s('cancel', lessonText('stashFile', 'cancelTitle'), lessonText('stashFile', 'cancelDescription'), stashCancel, {
      prepare: seed('dialog'),
      completion: { kind: 'absent', selector: '.dialog-modal' },
    }),
    s('unchanged', lessonText('stashFile', 'unchangedTitle'), lessonText('stashFile', 'unchangedDescription'), c('staging'), { prepare: seed() }),
    s('reopen-menu', lessonText('stashFile', 'reopenMenuTitle'), lessonText('stashFile', 'reopenMenuDescription'), stagingRow('unstaged', 'README.md'), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(c('stash-file')),
    }),
    s('reopen', lessonText('stashFile', 'reopenTitle'), lessonText('stashFile', 'reopenDescription'), c('stash-file'), {
      prepare: seed('menu'),
      completion: element(stashMessage),
    }),
    s('name', lessonText('stashFile', 'nameTitle'), lessonText('stashFile', 'nameDescription'), stashMessage, {
      prepare: seed('dialog'),
      completion: { kind: 'value', selector: stashMessage, value: name },
    }),
    s('save', lessonText('stashFile', 'saveTitle'), lessonText('stashFile', 'saveDescription'), stashConfirm, {
      prepare: seed('dialog', { name }),
      completion: saved,
    }),
    s('saved', lessonText('stashFile', 'savedTitle'), lessonText('stashFile', 'savedDescription'), c('staging'), { prepare: seed('saved') }),
    s('open-stashes', lessonText('stashFile', 'openStashesTitle'), lessonText('stashFile', 'openStashesDescription'), c('stash-panel-toggle'), {
      prepare: seed('saved'),
      completion: element(entry),
    }),
    s('entry', lessonText('stashFile', 'entryTitle'), lessonText('stashFile', 'entryDescription', { stashRef: 'stash@{0}' }), entry, {
      prepare: seed('saved', { stashes: true }),
    }),
    s('files', lessonText('stashFile', 'filesTitle'), lessonText('stashFile', 'filesDescription'), action('files'), {
      prepare: seed('saved', { stashes: true }),
      completion: element(file('README.md')),
    }),
    s('file-list', lessonText('stashFile', 'fileListTitle'), lessonText('stashFile', 'fileListDescription'), entry + ' .stash-file-list', {
      prepare: seed('saved', { stashes: true, files: true }),
    }),
    s('hide-files', lessonText('stashFile', 'hideFilesTitle'), lessonText('stashFile', 'hideFilesDescription'), action('files'), {
      prepare: seed('saved', { stashes: true, files: true }),
      completion: { kind: 'absent', selector: entry + ' .stash-file-list' },
    }),
    s('apply', lessonText('stashFile', 'applyTitle'), lessonText('stashFile', 'applyDescription'), action('apply'), {
      prepare: seed('saved', { stashes: true }),
      completion: applied,
    }),
    s('ordinary-index', lessonText('stashFile', 'ordinaryIndexTitle'), lessonText('stashFile', 'ordinaryIndexDescription'), c('staging'), {
      prepare: seed('applied'),
    }),
    s('open-diff', lessonText('stashFile', 'openDiffTitle'), lessonText('stashFile', 'openDiffDescription'), stagingRow('unstaged', 'README.md'), {
      prepare: seed('applied'),
      completion: element(viewer('unstaged')),
    }),
    s('read-diff', lessonText('stashFile', 'readDiffTitle'), lessonText('stashFile', 'readDiffDescription'), viewer('unstaged'), {
      prepare: seed('applied', { diff: 'unstaged' }),
    }),
    s('close-diff', lessonText('stashFile', 'closeDiffTitle'), lessonText('stashFile', 'closeDiffDescription'), c('close-file'), {
      prepare: seed('applied', { diff: 'unstaged' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('keep', lessonText('stashFile', 'keepTitle'), lessonText('stashFile', 'keepDescription'), entry, { prepare: seed('applied') }),
    s('drop', lessonText('stashFile', 'dropTitle'), lessonText('stashFile', 'dropDescription'), action('drop'), {
      prepare: seed('applied'),
      completion: element(action('confirm-drop')),
    }),
    s('cancel-drop', lessonText('stashFile', 'cancelDropTitle'), lessonText('stashFile', 'cancelDropDescription'), action('cancel-drop'), {
      prepare: seed('drop-dialog'),
      completion: element(action('drop')),
    }),
    s('retry-drop', lessonText('stashFile', 'retryDropTitle'), lessonText('stashFile', 'retryDropDescription'), action('drop'), {
      prepare: seed('applied'),
      completion: element(action('confirm-drop')),
    }),
    s('confirm-drop', lessonText('stashFile', 'confirmDropTitle'), lessonText('stashFile', 'confirmDropDescription'), action('confirm-drop'), {
      prepare: seed('drop-dialog'),
      completion: { kind: 'all', conditions: [element(emptyStashes), applied] },
    }),
    s('finish', lessonText('stashFile', 'finishTitle'), lessonText('stashFile', 'finishDescription'), c('staging'), { prepare: seed('dropped') }),
  ],
};
