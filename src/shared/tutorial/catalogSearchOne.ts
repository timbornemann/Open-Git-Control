import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { withTextViewSteps } from './fileTextViewSteps';
import {
  searchStep as s,
  searchRecipe as seed,
  searchSeed as p,
  searchState as state,
  searchResults as results,
  searchResult as result,
  searchReplace as replace,
  searchValue as value,
  replacementText,
  searchAll as all,
  searchViewer as viewer,
  c,
  editor,
  element,
} from './searchLessonHelpers';
const replacement = c('file-search-replacement');
export const TUTORIAL_SEARCH_ONE: TutorialChapter = {
  id: 'search-one',
  section: 'repo',
  title: lessonText('searchOne', 'searchOneTitle'),
  description: lessonText('searchOne', 'searchOneDescription'),
  question: lessonText('searchOne', 'searchOneQuestion'),
  keywords: tutorialKeywords(lessonText('searchOne', 'searchOneKeywords')),
  steps: [
    s('overview', lessonText('searchOne', 'overviewTitle'), lessonText('searchOne', 'overviewDescription'), c('file-search-toggle'), { continue: false }),
    s('open', lessonText('searchOne', 'openTitle'), lessonText('searchOne', 'openDescription'), c('file-search-toggle'), {
      completion: element('.working-search'),
    }),
    s('mode', lessonText('searchOne', 'modeTitle'), lessonText('searchOne', 'modeDescription'), c('file-search-contents'), {
      prepare: seed('base', { mode: 'filename', query: '' }),
      completion: element(c('file-search-replacement')),
    }),
    s('query', lessonText('searchOne', 'queryTitle'), lessonText('searchOne', 'queryDescription'), c('file-search-query'), {
      prepare: seed('base', { query: '' }),
      completion: value(c('file-search-query'), 'planet', 5),
    }),
    s('replacement-purpose', lessonText('searchOne', 'replacementPurposeTitle'), lessonText('searchOne', 'replacementPurposeDescription'), replacement, {
      prepare: seed(),
    }),
    s('replacement', lessonText('searchOne', 'replacementTitle'), lessonText('searchOne', 'replacementDescription'), replacement, {
      prepare: seed(),
      completion: all(value(replacement, replacementText), state()),
    }),
    s('scope', lessonText('searchOne', 'scopeTitle'), lessonText('searchOne', 'scopeDescription'), replace(), {
      prepare: seed('base', { replacement: replacementText }),
    }),
    s('replace', lessonText('searchOne', 'replaceTitle'), lessonText('searchOne', 'replaceDescription'), replace(), {
      prepare: seed('base', { replacement: replacementText }),
      completion: all(state('one'), element(results(4, 3))),
    }),
    s('result-count', lessonText('searchOne', 'resultCountTitle'), lessonText('searchOne', 'resultCountDescription'), c('file-search-summary'), {
      prepare: seed('one', { replacement: replacementText }),
    }),
    s('open-file', lessonText('searchOne', 'openFileTitle'), lessonText('searchOne', 'openFileDescription'), `${result()} .working-search-result-group__file`, {
      prepare: seed('one', { replacement: replacementText }),
      completion: element(viewer),
    }),
    s('read', lessonText('searchOne', 'readTitle'), lessonText('searchOne', 'readDescription'), editor, { prepare: seed('one', { file: true }) }),
    s('diff', lessonText('searchOne', 'diffTitle'), lessonText('searchOne', 'diffDescription'), '.file-viewer [data-file-tab="diff"]', {
      prepare: seed('one', { file: true }),
      completion: element(`${viewer}[data-tab="diff"]`),
    }),
    s('read-diff', lessonText('searchOne', 'readDiffTitle'), lessonText('searchOne', 'readDiffDescription'), '.file-viewer-diff', {
      prepare: seed('one', { file: true, diff: true }),
    }),
    s('close', lessonText('searchOne', 'closeTitle'), lessonText('searchOne', 'closeDescription'), c('close-file'), {
      prepare: seed('one', { file: true, diff: true }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('open-staging', lessonText('searchOne', 'openStagingTitle'), lessonText('searchOne', 'openStagingDescription'), c('open-staging'), {
      prepare: p('one'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('index', lessonText('searchOne', 'indexTitle'), lessonText('searchOne', 'indexDescription'), c('unstaged-files'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('one'),
    }),
    s('finish', lessonText('searchOne', 'finishTitle'), lessonText('searchOne', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('one'),
    }),
  ].flatMap(withTextViewSteps({ 'open-file': 'guides/Planet.md' })),
};
