import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { branchControl as c, branchRow as row, branchElement as element } from './branchLessonHelpers';
import { stagingRow, tree } from './stagingLessonHelpers';
import { graphRow, historyViewer as viewer } from './historyLessonHelpers';
import { stashStep as s, ordinaryAction as action, stashConfirm, stashCancel, emptyStashes } from './stashLessonHelpers';
import { stashBranchRecipe as seed, stashBranchName as name, stashBranchField as field } from './stashBranchHelpers';
export const TUTORIAL_STASH_BRANCH: TutorialChapter = {
  id: 'stash-branch',
  section: 'repo',
  title: lessonText('stashBranch', 'stashBranchTitle'),
  description: lessonText('stashBranch', 'stashBranchDescription'),
  question: lessonText('stashBranch', 'stashBranchQuestion'),
  keywords: tutorialKeywords(lessonText('stashBranch', 'stashBranchKeywords')),
  steps: [
    s('overview', lessonText('stashBranch', 'overviewTitle'), lessonText('stashBranch', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed(),
    }),
    s('source', lessonText('stashBranch', 'sourceTitle'), lessonText('stashBranch', 'sourceDescription'), graphRow(3), { prepare: seed() }),
    s('current', lessonText('stashBranch', 'currentTitle'), lessonText('stashBranch', 'currentDescription'), graphRow(4), { prepare: seed() }),
    s('open', lessonText('stashBranch', 'openTitle'), lessonText('stashBranch', 'openDescription'), action('branch'), {
      prepare: seed(),
      completion: element(field),
    }),
    s('purpose', lessonText('stashBranch', 'purposeTitle'), lessonText('stashBranch', 'purposeDescription'), '.dialog-modal', { prepare: seed('dialog') }),
    s('default-name', lessonText('stashBranch', 'defaultNameTitle'), lessonText('stashBranch', 'defaultNameDescription'), field, { prepare: seed('dialog') }),
    s('empty', lessonText('stashBranch', 'emptyTitle'), lessonText('stashBranch', 'emptyDescription'), field, {
      prepare: seed('dialog'),
      completion: { kind: 'value', selector: field, value: ['', ''] },
    }),
    s('required', lessonText('stashBranch', 'requiredTitle'), lessonText('stashBranch', 'requiredDescription'), field, { prepare: seed('empty') }),
    s('cancel', lessonText('stashBranch', 'cancelTitle'), lessonText('stashBranch', 'cancelDescription'), stashCancel, {
      prepare: seed('empty'),
      completion: { kind: 'absent', selector: '.dialog-modal' },
    }),
    s('unchanged', lessonText('stashBranch', 'unchangedTitle'), lessonText('stashBranch', 'unchangedDescription'), row('feature/begruessung', true), {
      prepare: seed(),
    }),
    s('retry', lessonText('stashBranch', 'retryTitle'), lessonText('stashBranch', 'retryDescription'), action('branch'), {
      prepare: seed(),
      completion: element(field),
    }),
    s('name', lessonText('stashBranch', 'nameTitle'), lessonText('stashBranch', 'nameDescription'), field, {
      prepare: seed('dialog'),
      completion: { kind: 'value', selector: field, value: [name, name] },
    }),
    s('name-explained', lessonText('stashBranch', 'nameExplainedTitle'), lessonText('stashBranch', 'nameExplainedDescription'), field, {
      prepare: seed('named'),
    }),
    s('create', lessonText('stashBranch', 'createTitle'), lessonText('stashBranch', 'createDescription'), stashConfirm, {
      prepare: seed('named'),
      completion: {
        kind: 'all',
        conditions: [
          element(row(name, true)),
          { kind: 'absent', selector: '.dialog-modal' },
          tree(['README.md'], ['README.md'], ['notes.txt'], {
            content: [
              { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'index' } },
              { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
              { path: 'notes.txt', source: 'worktree', value: { example: 'tree-files', version: 'note' } },
            ],
          }),
        ],
      },
    }),
    s('branch', lessonText('stashBranch', 'branchTitle'), lessonText('stashBranch', 'branchDescription'), row(name, true), { prepare: seed('result') }),
    s('base', lessonText('stashBranch', 'baseTitle'), lessonText('stashBranch', 'baseDescription'), graphRow(3), { prepare: seed('result') }),
    s('newer-kept', lessonText('stashBranch', 'newerKeptTitle'), lessonText('stashBranch', 'newerKeptDescription'), graphRow(4), { prepare: seed('result') }),
    s('index', lessonText('stashBranch', 'indexTitle'), lessonText('stashBranch', 'indexDescription'), c('staged-files'), { prepare: seed('result') }),
    s('open-index', lessonText('stashBranch', 'openIndexTitle'), lessonText('stashBranch', 'openIndexDescription'), stagingRow('staged', 'README.md'), {
      prepare: seed('result'),
      completion: element(viewer('staged')),
    }),
    s('index-content', lessonText('stashBranch', 'indexContentTitle'), lessonText('stashBranch', 'indexContentDescription'), viewer('staged'), {
      prepare: seed('result', 'staged'),
    }),
    s('close-index', lessonText('stashBranch', 'closeIndexTitle'), lessonText('stashBranch', 'closeIndexDescription'), c('close-file'), {
      prepare: seed('result', 'staged'),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('work', lessonText('stashBranch', 'workTitle'), lessonText('stashBranch', 'workDescription'), c('unstaged-files'), { prepare: seed('result') }),
    s('open-work', lessonText('stashBranch', 'openWorkTitle'), lessonText('stashBranch', 'openWorkDescription'), stagingRow('unstaged', 'README.md'), {
      prepare: seed('result'),
      completion: element(viewer('unstaged')),
    }),
    s('work-content', lessonText('stashBranch', 'workContentTitle'), lessonText('stashBranch', 'workContentDescription'), viewer('unstaged'), {
      prepare: seed('result', 'unstaged'),
    }),
    s('close-work', lessonText('stashBranch', 'closeWorkTitle'), lessonText('stashBranch', 'closeWorkDescription'), c('close-file'), {
      prepare: seed('result', 'unstaged'),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('new-file', lessonText('stashBranch', 'newFileTitle'), lessonText('stashBranch', 'newFileDescription'), c('untracked-files'), {
      prepare: seed('result'),
    }),
    s('backup-removed', lessonText('stashBranch', 'backupRemovedTitle'), lessonText('stashBranch', 'backupRemovedDescription'), emptyStashes, {
      prepare: seed('result'),
    }),
    s('finish', lessonText('stashBranch', 'finishTitle'), lessonText('stashBranch', 'finishDescription'), c('staging'), { prepare: seed('result') }),
  ],
};
