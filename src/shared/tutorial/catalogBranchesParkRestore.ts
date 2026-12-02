import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchStep, branchControl as c, branchRow as row, branchElement as element } from './branchLessonHelpers';
import { carryButton as button, carryFile as file } from './branchCarryHelpers';
import { branchParkRecipe as seed, restoreView, restoreResult, stashEntry as entry, stashAction as action } from './branchParkHelpers';
import { graphRow } from './historyLessonHelpers';
const s: typeof branchStep = (id, title, description, target, extra) => branchStep(id, title, description, target, { inspector: 'staging', ...extra });
const preview = '.branch-change-preview';
const selected = (group: 'staged' | 'unstaged' | 'new') => element(file(group) + '[aria-pressed="true"]');
export const TUTORIAL_BRANCHES_PARK_RESTORE: TutorialChapter = {
  id: 'branches-park-restore',
  section: 'repo',
  title: lessonText('branchesParkRestore', 'branchesParkRestoreTitle'),
  description: lessonText('branchesParkRestore', 'branchesParkRestoreDescription'),
  question: lessonText('branchesParkRestore', 'branchesParkRestoreQuestion'),
  keywords: tutorialKeywords(lessonText('branchesParkRestore', 'branchesParkRestoreKeywords')),
  steps: [
    s('overview', lessonText('branchesParkRestore', 'overviewTitle'), lessonText('branchesParkRestore', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed('parked'),
    }),
    s('return', lessonText('branchesParkRestore', 'returnTitle'), lessonText('branchesParkRestore', 'returnDescription'), row('main'), {
      prepare: seed('parked'),
      completion: element(restoreView),
    }),
    s('offer', lessonText('branchesParkRestore', 'offerTitle'), lessonText('branchesParkRestore', 'offerDescription'), restoreView, { prepare: seed('offer') }),
    s('sources', lessonText('branchesParkRestore', 'sourcesTitle'), lessonText('branchesParkRestore', 'sourcesDescription'), restoreView, {
      prepare: seed('offer'),
    }),
    s('open-index', lessonText('branchesParkRestore', 'openIndexTitle'), lessonText('branchesParkRestore', 'openIndexDescription'), file('staged'), {
      prepare: seed('offer'),
      completion: selected('staged'),
    }),
    s('saved-index', lessonText('branchesParkRestore', 'savedIndexTitle'), lessonText('branchesParkRestore', 'savedIndexDescription'), preview, {
      prepare: seed('offer', { preview: 'staged' }),
    }),
    s('open-work', lessonText('branchesParkRestore', 'openWorkTitle'), lessonText('branchesParkRestore', 'openWorkDescription'), file('unstaged'), {
      prepare: seed('offer', { preview: 'staged' }),
      completion: selected('unstaged'),
    }),
    s('saved-work', lessonText('branchesParkRestore', 'savedWorkTitle'), lessonText('branchesParkRestore', 'savedWorkDescription'), preview, {
      prepare: seed('offer', { preview: 'unstaged' }),
    }),
    s('open-new', lessonText('branchesParkRestore', 'openNewTitle'), lessonText('branchesParkRestore', 'openNewDescription'), file('new'), {
      prepare: seed('offer', { preview: 'unstaged' }),
      completion: selected('new'),
    }),
    s('saved-new', lessonText('branchesParkRestore', 'savedNewTitle'), lessonText('branchesParkRestore', 'savedNewDescription'), preview, {
      prepare: seed('offer', { preview: 'new' }),
    }),
    s('later', lessonText('branchesParkRestore', 'laterTitle'), lessonText('branchesParkRestore', 'laterDescription'), button('cancel'), {
      prepare: seed('offer', { preview: 'new' }),
      completion: { kind: 'absent', selector: '[role="dialog"]' },
    }),
    s('still-saved', lessonText('branchesParkRestore', 'stillSavedTitle'), lessonText('branchesParkRestore', 'stillSavedDescription'), c('staging'), {
      prepare: seed('later'),
    }),
    s(
      'open-stashes',
      lessonText('branchesParkRestore', 'openStashesTitle'),
      lessonText('branchesParkRestore', 'openStashesDescription'),
      c('stash-panel-toggle'),
      { prepare: seed('later'), completion: element(entry) },
    ),
    s('guided-entry', lessonText('branchesParkRestore', 'guidedEntryTitle'), lessonText('branchesParkRestore', 'guidedEntryDescription'), entry, {
      prepare: seed('later', { stashes: true }),
    }),
    s('apply', lessonText('branchesParkRestore', 'applyTitle'), lessonText('branchesParkRestore', 'applyDescription'), action('apply'), {
      prepare: seed('later', { stashes: true }),
      completion: element(restoreView),
    }),
    s('review-again', lessonText('branchesParkRestore', 'reviewAgainTitle'), lessonText('branchesParkRestore', 'reviewAgainDescription'), restoreView, {
      prepare: seed('manual-offer'),
    }),
    s('restore', lessonText('branchesParkRestore', 'restoreTitle'), lessonText('branchesParkRestore', 'restoreDescription'), button('confirm'), {
      prepare: seed('manual-offer'),
      completion: {
        kind: 'all',
        conditions: [
          element(restoreResult),
          element(row('main', true)),
          {
            kind: 'working-tree',
            staged: ['README.md'],
            unstaged: ['README.md'],
            untracked: ['notes.txt'],
            content: [
              { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'index' } },
              { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
              { path: 'notes.txt', source: 'worktree', value: { example: 'tree-files', version: 'note' } },
            ],
          },
        ],
      },
    }),
    s('restored', lessonText('branchesParkRestore', 'restoredTitle'), lessonText('branchesParkRestore', 'restoredDescription'), restoreResult, {
      prepare: seed('restore-result'),
    }),
    s('close', lessonText('branchesParkRestore', 'closeTitle'), lessonText('branchesParkRestore', 'closeDescription'), button('cancel'), {
      prepare: seed('restore-result'),
      completion: { kind: 'absent', selector: '[role="dialog"]' },
    }),
    s('index', lessonText('branchesParkRestore', 'indexTitle'), lessonText('branchesParkRestore', 'indexDescription'), c('staged-files'), {
      prepare: seed('restored'),
    }),
    s('work', lessonText('branchesParkRestore', 'workTitle'), lessonText('branchesParkRestore', 'workDescription'), c('unstaged-files'), {
      prepare: seed('restored'),
    }),
    s('new', lessonText('branchesParkRestore', 'newTitle'), lessonText('branchesParkRestore', 'newDescription'), c('untracked-files'), {
      prepare: seed('restored'),
    }),
    s(
      'show-backups',
      lessonText('branchesParkRestore', 'showBackupsTitle'),
      lessonText('branchesParkRestore', 'showBackupsDescription'),
      c('stash-panel-toggle'),
      { prepare: seed('restored'), completion: element(c('stashes') + ' .empty-state') },
    ),
    s(
      'backup-removed',
      lessonText('branchesParkRestore', 'backupRemovedTitle'),
      lessonText('branchesParkRestore', 'backupRemovedDescription'),
      c('stashes') + ' .empty-state',
      { prepare: seed('restored', { stashes: true }) },
    ),
    s('history', lessonText('branchesParkRestore', 'historyTitle'), lessonText('branchesParkRestore', 'historyDescription'), graphRow(4), {
      prepare: seed('restored'),
    }),
    s('finish', lessonText('branchesParkRestore', 'finishTitle'), lessonText('branchesParkRestore', 'finishDescription'), c('staging'), {
      prepare: seed('restored'),
    }),
  ],
};
