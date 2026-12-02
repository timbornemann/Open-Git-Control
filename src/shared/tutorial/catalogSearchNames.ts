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
  searchValue as value,
  searchAll as all,
  searchViewer as viewer,
  c,
  editor,
  element,
} from './searchLessonHelpers';
const query = c('file-search-query');
export const TUTORIAL_SEARCH_NAMES: TutorialChapter = {
  id: 'search-names',
  section: 'repo',
  title: lessonText('searchNames', 'searchNamesTitle'),
  description: lessonText('searchNames', 'searchNamesDescription'),
  question: lessonText('searchNames', 'searchNamesQuestion'),
  keywords: tutorialKeywords(lessonText('searchNames', 'searchNamesKeywords')),
  steps: [
    s('overview', lessonText('searchNames', 'overviewTitle'), lessonText('searchNames', 'overviewDescription'), c('file-search-toggle'), { continue: false }),
    s('open', lessonText('searchNames', 'openTitle'), lessonText('searchNames', 'openDescription'), c('file-search-toggle'), {
      completion: element('.working-search'),
    }),
    s('mode', lessonText('searchNames', 'modeTitle'), lessonText('searchNames', 'modeDescription'), c('file-search-names'), {
      prepare: seed('base', { mode: 'filename', query: '' }),
    }),
    s('query', lessonText('searchNames', 'queryTitle'), lessonText('searchNames', 'queryDescription'), query, {
      prepare: seed('base', { mode: 'filename', query: '' }),
      completion: value(query, 'planet', 3),
    }),
    s('results', lessonText('searchNames', 'resultsTitle'), lessonText('searchNames', 'resultsDescription'), '.working-search__results', {
      prepare: seed('base', { mode: 'filename' }),
    }),
    s('case-purpose', lessonText('searchNames', 'casePurposeTitle'), lessonText('searchNames', 'casePurposeDescription'), c('file-search-case'), {
      prepare: seed('base', { mode: 'filename' }),
    }),
    s('case', lessonText('searchNames', 'caseTitle'), lessonText('searchNames', 'caseDescription'), c('file-search-case'), {
      prepare: seed('base', { mode: 'filename' }),
      completion: all(element(`${c('file-search-case')}[aria-pressed="true"]`), element(results(2)), state()),
    }),
    s('capital', lessonText('searchNames', 'capitalTitle'), lessonText('searchNames', 'capitalDescription'), query, {
      prepare: seed('base', { mode: 'filename', matchCase: true, count: 2 }),
      completion: value(query, 'Planet', 1),
    }),
    s('open-file', lessonText('searchNames', 'openFileTitle'), lessonText('searchNames', 'openFileDescription'), `button${result()}`, {
      prepare: seed('base', { mode: 'filename', query: 'Planet', matchCase: true, count: 1 }),
      completion: element(viewer),
    }),
    s('contents', lessonText('searchNames', 'contentsTitle'), lessonText('searchNames', 'contentsDescription'), editor, {
      prepare: seed('base', { mode: 'filename', query: 'Planet', matchCase: true, count: 1, file: true }),
    }),
    s('close-file', lessonText('searchNames', 'closeFileTitle'), lessonText('searchNames', 'closeFileDescription'), c('close-file'), {
      prepare: seed('base', { mode: 'filename', query: 'Planet', matchCase: true, count: 1, file: true }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('case-off', lessonText('searchNames', 'caseOffTitle'), lessonText('searchNames', 'caseOffDescription'), c('file-search-case'), {
      prepare: seed('base', { mode: 'filename', query: 'Planet', matchCase: true, count: 1 }),
      completion: all(element(`${c('file-search-case')}[aria-pressed="false"]`), element(results(3))),
    }),
    s('path', lessonText('searchNames', 'pathTitle'), lessonText('searchNames', 'pathDescription'), query, {
      prepare: seed('base', { mode: 'filename' }),
      completion: value(query, 'guides/', 1),
    }),
    s('no-results', lessonText('searchNames', 'noResultsTitle'), lessonText('searchNames', 'noResultsDescription'), query, {
      prepare: seed('base', { mode: 'filename', query: 'guides/', count: 1 }),
      completion: value(query, 'missing-planet', 0),
    }),
    s('clear', lessonText('searchNames', 'clearTitle'), lessonText('searchNames', 'clearDescription'), query, {
      prepare: seed('base', { mode: 'filename', query: 'missing-planet', count: 0 }),
      completion: value(query, '', 0),
    }),
    s('close-search', lessonText('searchNames', 'closeSearchTitle'), lessonText('searchNames', 'closeSearchDescription'), c('file-search-toggle'), {
      prepare: seed('base', { mode: 'filename', query: '' }),
      completion: all(element(`${c('file-search-toggle')}[aria-pressed="false"]`), element('[data-file-path="guides"]'), state()),
    }),
    s('finish', lessonText('searchNames', 'finishTitle'), lessonText('searchNames', 'finishDescription'), c('file-search-toggle'), { prepare: p() }),
  ].flatMap(withTextViewSteps({ 'open-file': 'guides/Planet.md' })),
};
