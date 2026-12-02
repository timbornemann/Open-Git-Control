import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { withTextViewSteps } from './fileTextViewSteps';
import {
  searchStep as s,
  searchRecipe as seed,
  searchSeed as p,
  searchState as state,
  searchResults as results,
  searchHit as hit,
  searchValue as value,
  searchAll as all,
  searchViewer as viewer,
  c,
  element,
} from './searchLessonHelpers';
const query = c('file-search-query');
export const TUTORIAL_SEARCH_CONTENT: TutorialChapter = {
  id: 'search-content',
  section: 'repo',
  title: lessonText('searchContent', 'searchContentTitle'),
  description: lessonText('searchContent', 'searchContentDescription'),
  question: lessonText('searchContent', 'searchContentQuestion'),
  keywords: tutorialKeywords(lessonText('searchContent', 'searchContentKeywords')),
  steps: [
    s('overview', lessonText('searchContent', 'overviewTitle'), lessonText('searchContent', 'overviewDescription'), c('file-search-toggle'), {
      continue: false,
    }),
    s('open', lessonText('searchContent', 'openTitle'), lessonText('searchContent', 'openDescription'), c('file-search-toggle'), {
      completion: element('.working-search'),
    }),
    s('content-mode', lessonText('searchContent', 'contentModeTitle'), lessonText('searchContent', 'contentModeDescription'), c('file-search-contents'), {
      prepare: seed('base', { mode: 'filename', query: '' }),
      completion: all(element(`${c('file-search-contents')}[aria-selected="true"]`), element(c('file-search-replacement'))),
    }),
    s('query', lessonText('searchContent', 'queryTitle'), lessonText('searchContent', 'queryDescription'), query, {
      prepare: seed('base', { query: '' }),
      completion: all(value(query, 'planet', 5), element(results(5, 3))),
    }),
    s('summary', lessonText('searchContent', 'summaryTitle'), lessonText('searchContent', 'summaryDescription'), c('file-search-summary'), { prepare: seed() }),
    s(
      'groups',
      lessonText('searchContent', 'groupsTitle'),
      lessonText('searchContent', 'groupsDescription'),
      '[data-search-path="guides/Planet.md"] .working-search-result-group__file',
      { prepare: seed() },
    ),
    s(
      'location',
      lessonText('searchContent', 'locationTitle'),
      lessonText('searchContent', 'locationDescription'),
      `${hit()} .working-search-match__location`,
      { prepare: seed() },
    ),
    s('preview', lessonText('searchContent', 'previewTitle'), lessonText('searchContent', 'previewDescription'), `${hit()} .working-search-match__preview`, {
      prepare: seed(),
    }),
    s(
      'open-match',
      lessonText('searchContent', 'openMatchTitle'),
      lessonText('searchContent', 'openMatchDescription'),
      `${hit()} .working-search-match__open`,
      { prepare: seed(), completion: element(viewer) },
    ),
    s('saved-source', lessonText('searchContent', 'savedSourceTitle'), lessonText('searchContent', 'savedSourceDescription'), c('file-source'), {
      prepare: seed('base', { file: true }),
    }),
    s('close-file', lessonText('searchContent', 'closeFileTitle'), lessonText('searchContent', 'closeFileDescription'), c('close-file'), {
      prepare: seed('base', { file: true }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('case', lessonText('searchContent', 'caseTitle'), lessonText('searchContent', 'caseDescription'), c('file-search-case'), {
      prepare: seed(),
      completion: all(element(`${c('file-search-case')}[aria-pressed="true"]`), element(results(3)), state()),
    }),
    s('uppercase', lessonText('searchContent', 'uppercaseTitle'), lessonText('searchContent', 'uppercaseDescription'), query, {
      prepare: seed('base', { matchCase: true, count: 3 }),
      completion: value(query, 'PLANET', 1),
    }),
    s('literal', lessonText('searchContent', 'literalTitle'), lessonText('searchContent', 'literalDescription'), query, {
      prepare: seed('base', { query: 'PLANET', matchCase: true, count: 1 }),
      completion: value(query, '["planet"]', 1),
    }),
    s(
      'literal-result',
      lessonText('searchContent', 'literalResultTitle'),
      lessonText('searchContent', 'literalResultDescription'),
      '[data-search-path="src/planet.ts"] .working-search-match__preview',
      { prepare: seed('base', { query: '["planet"]', matchCase: true, count: 1 }) },
    ),
    s('clear', lessonText('searchContent', 'clearTitle'), lessonText('searchContent', 'clearDescription'), query, {
      prepare: seed('base', { query: '["planet"]', matchCase: true, count: 1 }),
      completion: value(query, '', 0),
    }),
    s('close-search', lessonText('searchContent', 'closeSearchTitle'), lessonText('searchContent', 'closeSearchDescription'), c('file-search-toggle'), {
      prepare: seed('base', { query: '', matchCase: true }),
      completion: all(element(`${c('file-search-toggle')}[aria-pressed="false"]`), state()),
    }),
    s('finish', lessonText('searchContent', 'finishTitle'), lessonText('searchContent', 'finishDescription'), c('file-search-toggle'), { prepare: p() }),
  ].flatMap(withTextViewSteps({ 'open-match': 'guides/Planet.md' })),
};
