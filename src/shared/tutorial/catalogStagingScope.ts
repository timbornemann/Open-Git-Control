import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion, TutorialStep, TutorialText } from './types';
import { step } from './catalogSteps';
const control = (name: string) => `[data-tutorial="${name}"]`;
const search = control('staging-search');
const all = ['README.md', 'package.json', 'src/app.ts', 'notes.txt', 'docs/ideas.md'];
const newFiles = ['notes.txt', 'docs/ideas.md'];
const readme = ['README.md'];
const modified = ['README.md', 'package.json'];
const seed = (staged: readonly string[] = [], filter = ''): TutorialStep['prepare'] => ({ staged, fill: [{ selector: search, value: [filter, filter] }] });
const files = (staged: readonly string[], unstaged: readonly string[], untracked: readonly string[]): TutorialCompletion => ({
  kind: 'working-tree',
  repoPath: '/tutorial/OGC-Lernprojekt',
  staged,
  unstaged,
  untracked,
});
const value = (text: string): TutorialCompletion => ({ kind: 'value', selector: search, value: [text, text] });
const s = (id: string, title: TutorialText, text: TutorialText, target = control('staging'), extra: Partial<TutorialStep> = {}) =>
  step(id, title, text, 'repo', target, { scenario: 'scope', inspector: 'staging', continue: true, ...extra });
export const TUTORIAL_STAGING_SCOPE: TutorialChapter = {
  id: 'staging-scope',
  section: 'repo',
  title: lessonText('stagingScope', 'stagingScopeTitle'),
  description: lessonText('stagingScope', 'stagingScopeDescription'),
  question: lessonText('stagingScope', 'stagingScopeQuestion'),
  keywords: tutorialKeywords(lessonText('stagingScope', 'stagingScopeKeywords')),
  steps: [
    s('overview', lessonText('stagingScope', 'overviewTitle'), lessonText('stagingScope', 'overviewDescription'), undefined, { continue: false }),
    s('search-explained', lessonText('stagingScope', 'searchExplainedTitle'), lessonText('stagingScope', 'searchExplainedDescription'), search),
    s('filter-readme', lessonText('stagingScope', 'filterReadmeTitle'), lessonText('stagingScope', 'filterReadmeDescription'), search, {
      completion: value('README'),
    }),
    s(
      'filtered-result',
      lessonText('stagingScope', 'filteredResultTitle'),
      lessonText('stagingScope', 'filteredResultDescription'),
      control('stage-modified-section'),
      { prepare: seed([], 'README') },
    ),
    s(
      'stage-filtered',
      lessonText('stagingScope', 'stageFilteredTitle'),
      lessonText('stagingScope', 'stageFilteredDescription'),
      control('stage-modified-section'),
      { prepare: seed([], 'README'), completion: files(['src/app.ts', ...readme], ['package.json'], newFiles) },
    ),
    s('hidden', lessonText('stagingScope', 'hiddenTitle'), lessonText('stagingScope', 'hiddenDescription'), control('staged-files'), {
      prepare: seed(readme, 'README'),
    }),
    s('clear-filter', lessonText('stagingScope', 'clearFilterTitle'), lessonText('stagingScope', 'clearFilterDescription'), search, {
      prepare: seed(readme, 'README'),
      completion: value(''),
    }),
    s(
      'modified-section',
      lessonText('stagingScope', 'modifiedSectionTitle'),
      lessonText('stagingScope', 'modifiedSectionDescription'),
      control('stage-modified-section'),
      { prepare: seed(readme) },
    ),
    s(
      'stage-modified',
      lessonText('stagingScope', 'stageModifiedTitle'),
      lessonText('stagingScope', 'stageModifiedDescription'),
      control('stage-modified-section'),
      { prepare: seed(readme), completion: files(['src/app.ts', 'README.md', 'package.json'], [], newFiles) },
    ),
    s('untracked', lessonText('stagingScope', 'untrackedTitle'), lessonText('stagingScope', 'untrackedDescription'), control('untracked-files'), {
      prepare: seed(modified),
    }),
    s('filter-notes', lessonText('stagingScope', 'filterNotesTitle'), lessonText('stagingScope', 'filterNotesDescription'), search, {
      prepare: seed(modified),
      completion: value('notes'),
    }),
    s('stage-new', lessonText('stagingScope', 'stageNewTitle'), lessonText('stagingScope', 'stageNewDescription'), control('stage-untracked-section'), {
      prepare: seed(modified, 'notes'),
      completion: files(['src/app.ts', ...modified, 'notes.txt'], [], ['docs/ideas.md']),
    }),
    s('clear-again', lessonText('stagingScope', 'clearAgainTitle'), lessonText('stagingScope', 'clearAgainDescription'), search, {
      prepare: seed([...modified, 'notes.txt'], 'notes'),
      completion: value(''),
    }),
    s(
      'unstage-explained',
      lessonText('stagingScope', 'unstageExplainedTitle'),
      lessonText('stagingScope', 'unstageExplainedDescription'),
      control('unstage-section'),
      { prepare: seed([...modified, 'notes.txt']) },
    ),
    s('filter-unstage', lessonText('stagingScope', 'filterUnstageTitle'), lessonText('stagingScope', 'filterUnstageDescription'), search, {
      prepare: seed([...modified, 'notes.txt']),
      completion: value('README'),
    }),
    s(
      'unstage-selected',
      lessonText('stagingScope', 'unstageSelectedTitle'),
      lessonText('stagingScope', 'unstageSelectedDescription'),
      control('unstage-section'),
      { prepare: seed([...modified, 'notes.txt'], 'README'), completion: files(['src/app.ts', 'package.json', 'notes.txt'], readme, ['docs/ideas.md']) },
    ),
    s(
      'whole-explained',
      lessonText('stagingScope', 'wholeExplainedTitle'),
      lessonText('stagingScope', 'wholeExplainedDescription'),
      control('stage-repository'),
      { prepare: seed(['package.json', 'notes.txt'], 'README') },
    ),
    s('stage-whole', lessonText('stagingScope', 'stageWholeTitle'), lessonText('stagingScope', 'stageWholeDescription'), control('stage-repository'), {
      prepare: seed(['package.json', 'notes.txt'], 'README'),
      completion: files(all, [], []),
    }),
    s('clear-final', lessonText('stagingScope', 'clearFinalTitle'), lessonText('stagingScope', 'clearFinalDescription'), search, {
      prepare: seed(all, 'README'),
      completion: value(''),
    }),
    s('review', lessonText('stagingScope', 'reviewTitle'), lessonText('stagingScope', 'reviewDescription'), control('staged-files'), { prepare: seed(all) }),
    s('unstage-all', lessonText('stagingScope', 'unstageAllTitle'), lessonText('stagingScope', 'unstageAllDescription'), control('unstage-section'), {
      prepare: seed(all),
      completion: files([], ['README.md', 'package.json', 'src/app.ts'], newFiles),
    }),
    s('finish', lessonText('stagingScope', 'finishTitle'), lessonText('stagingScope', 'finishDescription'), undefined, {
      prepare: { ...seed(), unstaged: ['src/app.ts'] },
    }),
  ],
};
