import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion } from './types';
import { branchStep, branchControl as c, branchRow as row, branchElement as element } from './branchLessonHelpers';
import {
  branchCarryRecipe as seed,
  carryBranch as branch,
  carryDialog as dialog,
  carryButton as button,
  carryField as field,
  carryName as name,
} from './branchCarryHelpers';
import { stagingRow } from './stagingLessonHelpers';
import { historyViewer as viewer, graphRow } from './historyLessonHelpers';
const s: typeof branchStep = (id, title, description, target, extra) => branchStep(id, title, description, target, { inspector: 'staging', ...extra });
const review = { dialog: 'review' as const };
const choice = { dialog: 'choice' as const };
const namedChoice = { ...choice, name };
const result = { dialog: 'result' as const, name };
const post = { post: true };
const state: TutorialCompletion = {
  kind: 'working-tree',
  staged: ['README.md'],
  unstaged: ['README.md'],
  untracked: ['notes.txt'],
  content: [
    { path: 'README.md', source: 'head', value: { example: 'history-readme', version: 'latest' } },
    { path: 'README.md', source: 'index', value: { example: 'history-readme', version: 'index' } },
    { path: 'README.md', source: 'worktree', value: { example: 'history-readme', version: 'work' } },
    { path: 'notes.txt', source: 'worktree', value: { example: 'tree-files', version: 'note' } },
  ],
};
const closedViewer: TutorialCompletion = { kind: 'absent', selector: '.file-viewer' };
export const TUTORIAL_BRANCHES_CARRY: TutorialChapter = {
  id: 'branches-carry',
  section: 'repo',
  title: lessonText('branchesCarry', 'branchesCarryTitle'),
  description: lessonText('branchesCarry', 'branchesCarryDescription'),
  question: lessonText('branchesCarry', 'branchesCarryQuestion'),
  keywords: tutorialKeywords(lessonText('branchesCarry', 'branchesCarryKeywords')),
  steps: [
    s('overview', lessonText('branchesCarry', 'overviewTitle'), lessonText('branchesCarry', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: seed(),
    }),
    s('request', lessonText('branchesCarry', 'requestTitle'), lessonText('branchesCarry', 'requestDescription'), row(branch), {
      prepare: seed(),
      completion: element('.branch-change-files'),
    }),
    s('review', lessonText('branchesCarry', 'reviewTitle'), lessonText('branchesCarry', 'reviewDescription'), '.branch-change-files', {
      prepare: seed(review),
    }),
    s('next', lessonText('branchesCarry', 'nextTitle'), lessonText('branchesCarry', 'nextDescription'), button('confirm'), {
      prepare: seed(review),
      completion: element(field),
    }),
    s('name', lessonText('branchesCarry', 'nameTitle'), lessonText('branchesCarry', 'nameDescription'), field, {
      prepare: seed(choice),
      completion: { kind: 'value', selector: field, value: name },
    }),
    s('carry-purpose', lessonText('branchesCarry', 'carryPurposeTitle'), lessonText('branchesCarry', 'carryPurposeDescription'), button('confirm'), {
      prepare: seed(namedChoice),
    }),
    s('park-purpose', lessonText('branchesCarry', 'parkPurposeTitle'), lessonText('branchesCarry', 'parkPurposeDescription'), button('secondary'), {
      prepare: seed(namedChoice),
    }),
    s('carry', lessonText('branchesCarry', 'carryTitle'), lessonText('branchesCarry', 'carryDescription'), button('confirm'), {
      prepare: seed(namedChoice),
      completion: {
        kind: 'all',
        conditions: [element(c('branch-change-result') + '[data-branch-change-restored="true"]'), element(row(branch, true)), state],
      },
    }),
    s('result', lessonText('branchesCarry', 'resultTitle'), lessonText('branchesCarry', 'resultDescription'), c('branch-change-result'), {
      prepare: seed(result),
    }),
    s('close', lessonText('branchesCarry', 'closeTitle'), lessonText('branchesCarry', 'closeDescription'), button('cancel'), {
      prepare: seed(result),
      completion: { kind: 'absent', selector: dialog },
    }),
    s('head', lessonText('branchesCarry', 'headTitle'), lessonText('branchesCarry', 'headDescription'), row(branch, true), { prepare: seed(post) }),
    s('history', lessonText('branchesCarry', 'historyTitle'), lessonText('branchesCarry', 'historyDescription'), graphRow(4), { prepare: seed(post) }),
    s('staged', lessonText('branchesCarry', 'stagedTitle'), lessonText('branchesCarry', 'stagedDescription'), c('staged-files'), { prepare: seed(post) }),
    s('open-staged', lessonText('branchesCarry', 'openStagedTitle'), lessonText('branchesCarry', 'openStagedDescription'), stagingRow('staged', 'README.md'), {
      prepare: seed(post),
      completion: element(viewer('staged')),
    }),
    s('staged-content', lessonText('branchesCarry', 'stagedContentTitle'), lessonText('branchesCarry', 'stagedContentDescription'), viewer('staged'), {
      prepare: seed({ ...post, diff: 'staged' }),
    }),
    s('close-staged', lessonText('branchesCarry', 'closeStagedTitle'), lessonText('branchesCarry', 'closeStagedDescription'), c('close-file'), {
      prepare: seed({ ...post, diff: 'staged' }),
      completion: closedViewer,
    }),
    s('unstaged', lessonText('branchesCarry', 'unstagedTitle'), lessonText('branchesCarry', 'unstagedDescription'), c('unstaged-files'), {
      prepare: seed(post),
    }),
    s(
      'open-unstaged',
      lessonText('branchesCarry', 'openUnstagedTitle'),
      lessonText('branchesCarry', 'openUnstagedDescription'),
      stagingRow('unstaged', 'README.md'),
      { prepare: seed(post), completion: element(viewer('unstaged')) },
    ),
    s('working-content', lessonText('branchesCarry', 'workingContentTitle'), lessonText('branchesCarry', 'workingContentDescription'), viewer('unstaged'), {
      prepare: seed({ ...post, diff: 'unstaged' }),
    }),
    s('close-unstaged', lessonText('branchesCarry', 'closeUnstagedTitle'), lessonText('branchesCarry', 'closeUnstagedDescription'), c('close-file'), {
      prepare: seed({ ...post, diff: 'unstaged' }),
      completion: closedViewer,
    }),
    s('untracked', lessonText('branchesCarry', 'untrackedTitle'), lessonText('branchesCarry', 'untrackedDescription'), c('untracked-files'), {
      prepare: seed(post),
    }),
    s('finish', lessonText('branchesCarry', 'finishTitle'), lessonText('branchesCarry', 'finishDescription'), c('staging'), { prepare: seed(post) }),
  ],
};
