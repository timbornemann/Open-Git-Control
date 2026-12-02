import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchControl as c, branchElement as element } from './branchLessonHelpers';
import { stagingRow, tree } from './stagingLessonHelpers';
import { graphRow, historyViewer as viewer } from './historyLessonHelpers';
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
const seed = (stage: StashStage = 'start', stashes = false, files = false, named = false, diff = false) =>
  ordinaryStashRecipe({ scope: 'all', stage, stashes, files, ...(named ? { name: ordinaryName('all') } : {}), ...(diff ? { diff: 'unstaged' } : {}) });
const returned = tree([], ['README.md'], ['notes.txt'], {
  content: [
    { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'latest' } },
    { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
    { path: 'notes.txt', source: 'worktree', value: { example: 'tree-files', version: 'note' } },
  ],
});
export const TUTORIAL_STASH_ALL: TutorialChapter = {
  id: 'stash-all',
  section: 'repo',
  title: lessonText('stashAll', 'stashAllTitle'),
  description: lessonText('stashAll', 'stashAllDescription'),
  question: lessonText('stashAll', 'stashAllQuestion'),
  keywords: tutorialKeywords(lessonText('stashAll', 'stashAllKeywords')),
  steps: [
    s('overview', lessonText('stashAll', 'overviewTitle'), lessonText('stashAll', 'overviewDescription'), c('staging'), { continue: false, prepare: seed() }),
    s('new-file', lessonText('stashAll', 'newFileTitle'), lessonText('stashAll', 'newFileDescription'), stagingRow('untracked', 'notes.txt'), {
      prepare: seed(),
    }),
    s('menu', lessonText('stashAll', 'menuTitle'), lessonText('stashAll', 'menuDescription'), stagingRow('untracked', 'notes.txt'), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(c('stash-all')),
    }),
    s('scope', lessonText('stashAll', 'scopeTitle'), lessonText('stashAll', 'scopeDescription'), c('stash-all'), { prepare: seed('menu') }),
    s('open', lessonText('stashAll', 'openTitle'), lessonText('stashAll', 'openDescription'), c('stash-all'), {
      prepare: seed('menu'),
      completion: element(stashMessage),
    }),
    s('counts', lessonText('stashAll', 'countsTitle'), lessonText('stashAll', 'countsDescription'), '.dialog-modal', { prepare: seed('dialog') }),
    s('name', lessonText('stashAll', 'nameTitle'), lessonText('stashAll', 'nameDescription'), stashMessage, {
      prepare: seed('dialog'),
      completion: { kind: 'value', selector: stashMessage, value: ordinaryName('all') },
    }),
    s('cancel', lessonText('stashAll', 'cancelTitle'), lessonText('stashAll', 'cancelDescription'), stashCancel, {
      prepare: seed('dialog', false, false, true),
      completion: { kind: 'absent', selector: '.dialog-modal' },
    }),
    s('unchanged', lessonText('stashAll', 'unchangedTitle'), lessonText('stashAll', 'unchangedDescription'), c('staging'), { prepare: seed() }),
    s('retry-menu', lessonText('stashAll', 'retryMenuTitle'), lessonText('stashAll', 'retryMenuDescription'), stagingRow('untracked', 'notes.txt'), {
      prepare: seed(),
      gesture: 'contextmenu',
      completion: element(c('stash-all')),
    }),
    s('retry-open', lessonText('stashAll', 'retryOpenTitle'), lessonText('stashAll', 'retryOpenDescription'), c('stash-all'), {
      prepare: seed('menu'),
      completion: element(stashMessage),
    }),
    s('name-again', lessonText('stashAll', 'nameAgainTitle'), lessonText('stashAll', 'nameAgainDescription'), stashMessage, {
      prepare: seed('dialog'),
      completion: { kind: 'value', selector: stashMessage, value: ordinaryName('all') },
    }),
    s('save', lessonText('stashAll', 'saveTitle'), lessonText('stashAll', 'saveDescription'), stashConfirm, {
      prepare: seed('dialog', false, false, true),
      completion: tree([], [], [], { absent: ['notes.txt'] }),
    }),
    s('clean', lessonText('stashAll', 'cleanTitle'), lessonText('stashAll', 'cleanDescription'), c('staging'), { prepare: seed('saved') }),
    s('open-stashes', lessonText('stashAll', 'openStashesTitle'), lessonText('stashAll', 'openStashesDescription'), c('stash-panel-toggle'), {
      prepare: seed('saved'),
      completion: element(entry),
    }),
    s('files', lessonText('stashAll', 'filesTitle'), lessonText('stashAll', 'filesDescription'), action('files'), {
      prepare: seed('saved', true),
      completion: element(file('notes.txt')),
    }),
    s('both-files', lessonText('stashAll', 'bothFilesTitle'), lessonText('stashAll', 'bothFilesDescription'), entry + ' .stash-file-list', {
      prepare: seed('saved', true, true),
    }),
    s('hide-files', lessonText('stashAll', 'hideFilesTitle'), lessonText('stashAll', 'hideFilesDescription'), action('files'), {
      prepare: seed('saved', true, true),
      completion: { kind: 'absent', selector: entry + ' .stash-file-list' },
    }),
    s('pop-choice', lessonText('stashAll', 'popChoiceTitle'), lessonText('stashAll', 'popChoiceDescription'), action('pop'), { prepare: seed('saved', true) }),
    s('pop', lessonText('stashAll', 'popTitle'), lessonText('stashAll', 'popDescription'), action('pop'), {
      prepare: seed('saved', true),
      completion: { kind: 'all', conditions: [returned, element(emptyStashes)] },
    }),
    s('returned', lessonText('stashAll', 'returnedTitle'), lessonText('stashAll', 'returnedDescription'), c('staging'), { prepare: seed('popped') }),
    s('note-returned', lessonText('stashAll', 'noteReturnedTitle'), lessonText('stashAll', 'noteReturnedDescription'), c('untracked-files'), {
      prepare: seed('popped'),
    }),
    s('open-diff', lessonText('stashAll', 'openDiffTitle'), lessonText('stashAll', 'openDiffDescription'), stagingRow('unstaged', 'README.md'), {
      prepare: seed('popped'),
      completion: element(viewer('unstaged')),
    }),
    s('read-diff', lessonText('stashAll', 'readDiffTitle'), lessonText('stashAll', 'readDiffDescription'), viewer('unstaged'), {
      prepare: seed('popped', false, false, false, true),
    }),
    s('close-diff', lessonText('stashAll', 'closeDiffTitle'), lessonText('stashAll', 'closeDiffDescription'), c('close-file'), {
      prepare: seed('popped', false, false, false, true),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('backup-removed', lessonText('stashAll', 'backupRemovedTitle'), lessonText('stashAll', 'backupRemovedDescription'), emptyStashes, {
      prepare: seed('popped'),
    }),
    s('history', lessonText('stashAll', 'historyTitle'), lessonText('stashAll', 'historyDescription'), graphRow(4), { prepare: seed('popped') }),
    s('finish', lessonText('stashAll', 'finishTitle'), lessonText('stashAll', 'finishDescription'), c('staging'), { prepare: seed('popped') }),
  ],
};
