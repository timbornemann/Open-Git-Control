import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { scopeStep as s, scopeRecipe as seed, stagingControl as c, stagingRow as row, modifiedScopeFiles, tree, element } from './stagingLessonHelpers';

const menu = '.staging-context-menu';
const guide = 'docs/drafts/guide.md';
const output = 'tmp/build/output.log';
const cache = 'tmp/cache/item.log';
const edits = [guide, output, cache].map((path) => ({ path, content: lessonText('stagingIgnoreFolders', 'content', { path }) }));
const recipe = (options: NonNullable<Parameters<typeof seed>[0]> = {}, filter = 'docs') => seed({ edits, ...options }, filter);
const content = (rule: string) => [{ path: '.gitignore', source: 'worktree' as const, value: [rule + '\n', rule + '\n'] as TutorialText }];
const remaining = ['notes.txt', 'docs/ideas.md', guide];

export const TUTORIAL_STAGING_IGNORE_FOLDERS: TutorialChapter = {
  id: 'staging-ignore-folders',
  section: 'repo',
  title: lessonText('stagingIgnoreFolders', 'stagingIgnoreFoldersTitle'),
  description: lessonText('stagingIgnoreFolders', 'stagingIgnoreFoldersDescription'),
  question: lessonText('stagingIgnoreFolders', 'stagingIgnoreFoldersQuestion'),
  keywords: tutorialKeywords(lessonText('stagingIgnoreFolders', 'stagingIgnoreFoldersKeywords')),
  steps: [
    s('overview', lessonText('stagingIgnoreFolders', 'overviewTitle'), lessonText('stagingIgnoreFolders', 'overviewDescription'), row('untracked', guide), {
      continue: false,
      prepare: recipe(),
    }),
    s(
      'open-folder-menu',
      lessonText('stagingIgnoreFolders', 'openFolderMenuTitle'),
      lessonText('stagingIgnoreFolders', 'openFolderMenuDescription'),
      row('untracked', guide),
      { prepare: recipe(), completion: element(menu) },
    ),
    s(
      'folder-scope',
      lessonText('stagingIgnoreFolders', 'folderScopeTitle'),
      lessonText('stagingIgnoreFolders', 'folderScopeDescription'),
      c('ignore-folder'),
      { prepare: recipe({ contextMenu: row('untracked', guide) }) },
    ),
    s(
      'ignore-folder',
      lessonText('stagingIgnoreFolders', 'ignoreFolderTitle'),
      lessonText('stagingIgnoreFolders', 'ignoreFolderDescription'),
      c('ignore-folder'),
      {
        prepare: recipe({ contextMenu: row('untracked', guide) }),
        completion: tree(['src/app.ts'], modifiedScopeFiles, ['.gitignore', 'notes.txt', 'docs/ideas.md', output, cache], { content: content('docs/drafts/') }),
      },
    ),
    s(
      'folder-result',
      lessonText('stagingIgnoreFolders', 'folderResultTitle'),
      lessonText('stagingIgnoreFolders', 'folderResultDescription'),
      row('untracked', 'docs/ideas.md'),
      { prepare: recipe({ ignore: ['docs/drafts/'] }) },
    ),
    s(
      'parent-case',
      lessonText('stagingIgnoreFolders', 'parentCaseTitle'),
      lessonText('stagingIgnoreFolders', 'parentCaseDescription'),
      row('untracked', output),
      { continue: false, prepare: recipe({}, 'tmp') },
    ),
    s(
      'open-parent-menu',
      lessonText('stagingIgnoreFolders', 'openParentMenuTitle'),
      lessonText('stagingIgnoreFolders', 'openParentMenuDescription'),
      row('untracked', output),
      { prepare: recipe({}, 'tmp'), completion: element(menu) },
    ),
    s(
      'parent-scope',
      lessonText('stagingIgnoreFolders', 'parentScopeTitle'),
      lessonText('stagingIgnoreFolders', 'parentScopeDescription'),
      c('ignore-parent'),
      { prepare: recipe({ contextMenu: row('untracked', output) }, 'tmp') },
    ),
    s(
      'ignore-parent',
      lessonText('stagingIgnoreFolders', 'ignoreParentTitle'),
      lessonText('stagingIgnoreFolders', 'ignoreParentDescription'),
      c('ignore-parent'),
      {
        prepare: recipe({ contextMenu: row('untracked', output) }, 'tmp'),
        completion: tree(['src/app.ts'], modifiedScopeFiles, ['.gitignore', ...remaining], { content: content('tmp/') }),
      },
    ),
    s(
      'clear-search',
      lessonText('stagingIgnoreFolders', 'clearSearchTitle'),
      lessonText('stagingIgnoreFolders', 'clearSearchDescription'),
      c('staging-search'),
      { prepare: recipe({ ignore: ['tmp/'] }, 'tmp'), completion: { kind: 'value', selector: c('staging-search'), value: ['', ''] } },
    ),
    s(
      'rule-file',
      lessonText('stagingIgnoreFolders', 'ruleFileTitle'),
      lessonText('stagingIgnoreFolders', 'ruleFileDescription'),
      row('untracked', '.gitignore'),
      { prepare: recipe({ ignore: ['tmp/'] }, '') },
    ),
    s(
      'stage-rule',
      lessonText('stagingIgnoreFolders', 'stageRuleTitle'),
      lessonText('stagingIgnoreFolders', 'stageRuleDescription'),
      `${row('untracked', '.gitignore')} ${c('stage-file')}`,
      {
        prepare: recipe({ ignore: ['tmp/'] }, ''),
        completion: tree(['src/app.ts', '.gitignore'], modifiedScopeFiles, remaining, { content: content('tmp/') }),
      },
    ),
    s(
      'rule-staged',
      lessonText('stagingIgnoreFolders', 'ruleStagedTitle'),
      lessonText('stagingIgnoreFolders', 'ruleStagedDescription'),
      row('staged', '.gitignore'),
      { prepare: recipe({ ignore: ['tmp/'], staged: ['.gitignore'] }, '') },
    ),
    s('finish', lessonText('stagingIgnoreFolders', 'finishTitle'), lessonText('stagingIgnoreFolders', 'finishDescription'), c('staging'), {
      prepare: recipe({ ignore: ['tmp/'], staged: ['.gitignore'] }, ''),
    }),
  ],
};
