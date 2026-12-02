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
  replacementText,
  searchAll as all,
  searchViewer as viewer,
  c,
  editor,
  element,
  dialog,
  confirmDialog,
  cancelDialog,
} from './searchLessonHelpers';
export const TUTORIAL_SEARCH_ALL: TutorialChapter = {
  id: 'search-all',
  section: 'repo',
  title: lessonText('searchAll', 'searchAllTitle'),
  description: lessonText('searchAll', 'searchAllDescription'),
  question: lessonText('searchAll', 'searchAllQuestion'),
  keywords: tutorialKeywords(lessonText('searchAll', 'searchAllKeywords')),
  steps: [
    s('overview', lessonText('searchAll', 'overviewTitle'), lessonText('searchAll', 'overviewDescription'), c('file-search-toggle'), { continue: false }),
    s('open', lessonText('searchAll', 'openTitle'), lessonText('searchAll', 'openDescription'), c('file-search-toggle'), {
      completion: element('.working-search'),
    }),
    s('mode', lessonText('searchAll', 'modeTitle'), lessonText('searchAll', 'modeDescription'), c('file-search-contents'), {
      prepare: seed('base', { mode: 'filename', query: '' }),
      completion: element(c('file-search-all')),
    }),
    s('query', lessonText('searchAll', 'queryTitle'), lessonText('searchAll', 'queryDescription'), c('file-search-query'), {
      prepare: seed('base', { query: '' }),
      completion: all(value(c('file-search-query'), 'planet', 5), element(results(5, 3))),
    }),
    s('replacement', lessonText('searchAll', 'replacementTitle'), lessonText('searchAll', 'replacementDescription'), c('file-search-replacement'), {
      prepare: seed(),
      completion: all(value(c('file-search-replacement'), replacementText), state()),
    }),
    s('scope', lessonText('searchAll', 'scopeTitle'), lessonText('searchAll', 'scopeDescription'), c('file-search-all'), {
      prepare: seed('base', { replacement: replacementText }),
    }),
    s('open-confirm', lessonText('searchAll', 'openConfirmTitle'), lessonText('searchAll', 'openConfirmDescription'), c('file-search-all'), {
      prepare: seed('base', { replacement: replacementText }),
      completion: element(confirmDialog),
    }),
    s('warning', lessonText('searchAll', 'warningTitle'), lessonText('searchAll', 'warningDescription'), dialog, {
      prepare: seed('base', { replacement: replacementText, confirm: true }),
    }),
    s('cancel', lessonText('searchAll', 'cancelTitle'), lessonText('searchAll', 'cancelDescription'), cancelDialog, {
      prepare: seed('base', { replacement: replacementText, confirm: true }),
      completion: all({ kind: 'absent', selector: dialog }, state(), element(results(5, 3))),
    }),
    s('preserved', lessonText('searchAll', 'preservedTitle'), lessonText('searchAll', 'preservedDescription'), c('file-search-summary'), {
      prepare: seed('base', { replacement: replacementText }),
    }),
    s('reopen', lessonText('searchAll', 'reopenTitle'), lessonText('searchAll', 'reopenDescription'), c('file-search-all'), {
      prepare: seed('base', { replacement: replacementText }),
      completion: element(confirmDialog),
    }),
    s('replace-all', lessonText('searchAll', 'replaceAllTitle'), lessonText('searchAll', 'replaceAllDescription'), confirmDialog, {
      prepare: seed('base', { replacement: replacementText, confirm: true }),
      completion: all(state('all'), { kind: 'absent', selector: dialog }, element(results(0, 0))),
    }),
    s('no-matches', lessonText('searchAll', 'noMatchesTitle'), lessonText('searchAll', 'noMatchesDescription'), c('file-search-summary'), {
      prepare: seed('all', { replacement: replacementText }),
    }),
    s('names', lessonText('searchAll', 'namesTitle'), lessonText('searchAll', 'namesDescription'), c('file-search-names'), {
      prepare: seed('all', { replacement: replacementText }),
      completion: all(element(`${c('file-search-names')}[aria-selected="true"]`), element(results(3, 3))),
    }),
    s('paths-preserved', lessonText('searchAll', 'pathsPreservedTitle'), lessonText('searchAll', 'pathsPreservedDescription'), '.working-search__results', {
      prepare: seed('all', { mode: 'filename' }),
    }),
    s('contents', lessonText('searchAll', 'contentsTitle'), lessonText('searchAll', 'contentsDescription'), c('file-search-contents'), {
      prepare: seed('all', { mode: 'filename' }),
      completion: all(element(`${c('file-search-contents')}[aria-selected="true"]`), element(results(0))),
    }),
    s('new-query', lessonText('searchAll', 'newQueryTitle'), lessonText('searchAll', 'newQueryDescription'), c('file-search-query'), {
      prepare: seed('all'),
      completion: all(value(c('file-search-query'), replacementText, 5), element(results(5, 3))),
    }),
    s('open-file', lessonText('searchAll', 'openFileTitle'), lessonText('searchAll', 'openFileDescription'), `${result()} .working-search-result-group__file`, {
      prepare: seed('all', { query: replacementText, count: 5 }),
      completion: element(viewer),
    }),
    s('read', lessonText('searchAll', 'readTitle'), lessonText('searchAll', 'readDescription'), editor, {
      prepare: seed('all', { query: replacementText, count: 5, file: true }),
    }),
    s('diff', lessonText('searchAll', 'diffTitle'), lessonText('searchAll', 'diffDescription'), '.file-viewer [data-file-tab="diff"]', {
      prepare: seed('all', { query: replacementText, count: 5, file: true }),
      completion: element(`${viewer}[data-tab="diff"]`),
    }),
    s('read-diff', lessonText('searchAll', 'readDiffTitle'), lessonText('searchAll', 'readDiffDescription'), '.file-viewer-diff', {
      prepare: seed('all', { query: replacementText, count: 5, file: true, diff: true }),
    }),
    s('close', lessonText('searchAll', 'closeTitle'), lessonText('searchAll', 'closeDescription'), c('close-file'), {
      prepare: seed('all', { query: replacementText, count: 5, file: true, diff: true }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('open-staging', lessonText('searchAll', 'openStagingTitle'), lessonText('searchAll', 'openStagingDescription'), c('open-staging'), {
      prepare: p('all'),
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('searchAll', 'finishTitle'), lessonText('searchAll', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
      prepare: p('all'),
    }),
  ].flatMap(withTextViewSteps({ 'open-file': 'guides/Planet.md' })),
};
