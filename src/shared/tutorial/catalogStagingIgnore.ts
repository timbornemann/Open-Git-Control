import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { scopeStep as s, scopeRecipe as seed, stagingControl as c, stagingRow as row, modifiedScopeFiles, tree, element } from './stagingLessonHelpers';

const menu = '.staging-context-menu';
const notes = row('untracked', 'notes.txt');
const readme = row('unstaged', 'README.md');
const ignore = (pattern: string) => [{ path: '.gitignore', source: 'worktree' as const, value: [pattern + '\n', pattern + '\n'] as TutorialText }];
const result = (pattern: string, untracked: string[]) => tree(['src/app.ts'], modifiedScopeFiles, ['.gitignore', ...untracked], { content: ignore(pattern) });

export const TUTORIAL_STAGING_IGNORE: TutorialChapter = {
  id: 'staging-ignore',
  section: 'repo',
  title: lessonText('stagingIgnore', 'stagingIgnoreTitle'),
  description: lessonText('stagingIgnore', 'stagingIgnoreDescription'),
  question: lessonText('stagingIgnore', 'stagingIgnoreQuestion'),
  keywords: tutorialKeywords(lessonText('stagingIgnore', 'stagingIgnoreKeywords')),
  steps: [
    s('overview', lessonText('stagingIgnore', 'overviewTitle'), lessonText('stagingIgnore', 'overviewDescription'), notes, { continue: false }),
    s('open-file-menu', lessonText('stagingIgnore', 'openFileMenuTitle'), lessonText('stagingIgnore', 'openFileMenuDescription'), notes, {
      completion: element(menu),
    }),
    s('file-rule', lessonText('stagingIgnore', 'fileRuleTitle'), lessonText('stagingIgnore', 'fileRuleDescription'), c('ignore-file'), {
      prepare: seed({ contextMenu: notes }),
    }),
    s('ignore-file', lessonText('stagingIgnore', 'ignoreFileTitle'), lessonText('stagingIgnore', 'ignoreFileDescription'), c('ignore-file'), {
      prepare: seed({ contextMenu: notes }),
      completion: result('notes.txt', ['docs/ideas.md']),
    }),
    s('file-result', lessonText('stagingIgnore', 'fileResultTitle'), lessonText('stagingIgnore', 'fileResultDescription'), row('untracked', '.gitignore'), {
      prepare: seed({ ignore: ['notes.txt'] }),
    }),
    s('type-case', lessonText('stagingIgnore', 'typeCaseTitle'), lessonText('stagingIgnore', 'typeCaseDescription'), row('untracked', 'docs/ideas.md'), {
      continue: false,
    }),
    s(
      'open-type-menu',
      lessonText('stagingIgnore', 'openTypeMenuTitle'),
      lessonText('stagingIgnore', 'openTypeMenuDescription'),
      row('untracked', 'docs/ideas.md'),
      { completion: element(menu) },
    ),
    s('ignore-type', lessonText('stagingIgnore', 'ignoreTypeTitle'), lessonText('stagingIgnore', 'ignoreTypeDescription'), c('ignore-type'), {
      prepare: seed({ contextMenu: row('untracked', 'docs/ideas.md') }),
      completion: result('*.md', ['notes.txt']),
    }),
    s('type-result', lessonText('stagingIgnore', 'typeResultTitle'), lessonText('stagingIgnore', 'typeResultDescription'), readme, {
      prepare: seed({ ignore: ['*.md'] }),
    }),
    s('staged-case', lessonText('stagingIgnore', 'stagedCaseTitle'), lessonText('stagingIgnore', 'stagedCaseDescription'), row('staged', 'notes.txt'), {
      continue: false,
      prepare: seed({ staged: ['notes.txt'] }),
    }),
    s(
      'open-staged-menu',
      lessonText('stagingIgnore', 'openStagedMenuTitle'),
      lessonText('stagingIgnore', 'openStagedMenuDescription'),
      row('staged', 'notes.txt'),
      { prepare: seed({ staged: ['notes.txt'] }), completion: element(menu) },
    ),
    s('ignore-staged', lessonText('stagingIgnore', 'ignoreStagedTitle'), lessonText('stagingIgnore', 'ignoreStagedDescription'), c('ignore-file'), {
      prepare: seed({ staged: ['notes.txt'], contextMenu: row('staged', 'notes.txt') }),
      completion: result('notes.txt', ['docs/ideas.md']),
    }),
    s('tracked-case', lessonText('stagingIgnore', 'trackedCaseTitle'), lessonText('stagingIgnore', 'trackedCaseDescription'), readme, { continue: false }),
    s('open-tracked-menu', lessonText('stagingIgnore', 'openTrackedMenuTitle'), lessonText('stagingIgnore', 'openTrackedMenuDescription'), readme, {
      completion: element(menu),
    }),
    s('ignore-tracked', lessonText('stagingIgnore', 'ignoreTrackedTitle'), lessonText('stagingIgnore', 'ignoreTrackedDescription'), c('ignore-file'), {
      prepare: seed({ contextMenu: readme }),
      completion: result('README.md', ['notes.txt', 'docs/ideas.md']),
    }),
    s('reopen-tracked-menu', lessonText('stagingIgnore', 'reopenTrackedMenuTitle'), lessonText('stagingIgnore', 'reopenTrackedMenuDescription'), readme, {
      prepare: seed({ ignore: ['README.md'] }),
      completion: element(menu),
    }),
    s('repeat-rule', lessonText('stagingIgnore', 'repeatRuleTitle'), lessonText('stagingIgnore', 'repeatRuleDescription'), c('ignore-file'), {
      prepare: seed({ ignore: ['README.md'], contextMenu: readme }),
      action: 'ignore-repeated',
      completion: result('README.md', ['notes.txt', 'docs/ideas.md']),
    }),
    s('finish', lessonText('stagingIgnore', 'finishTitle'), lessonText('stagingIgnore', 'finishDescription'), c('staging'), {
      prepare: seed({ ignore: ['README.md'] }),
    }),
  ],
};
