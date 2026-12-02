import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion, TutorialText } from './types';
import {
  commitSearchStep as s,
  commitSearchRecipe as seed,
  commitSearchState as state,
  selectedCommit as selected,
  c,
  hash,
  element,
} from './commitSearchLessonHelpers';
const query = c('commit-search-query');
const scope = c('commit-search-scope');
const value = (selector: string, text: string, field: Parameters<typeof state>[0], search: string, count: number): TutorialCompletion => ({
  kind: 'all',
  conditions: [{ kind: 'value', selector, value: [text, text] }, state(field, [search, search], count)],
});
const pair = (text: string): TutorialText => [text, text];
const opened = { actions: [{ expand: c('inspector-toggle') }] } as const;
export const TUTORIAL_HISTORY_SEARCH: TutorialChapter = {
  id: 'history-search',
  section: 'repo',
  title: lessonText('historySearch', 'historySearchTitle'),
  description: lessonText('historySearch', 'historySearchDescription'),
  question: lessonText('historySearch', 'historySearchQuestion'),
  keywords: tutorialKeywords(lessonText('historySearch', 'historySearchKeywords')),
  steps: [
    s('overview', lessonText('historySearch', 'overviewTitle'), lessonText('historySearch', 'overviewDescription'), c('inspector-toggle'), {
      continue: false,
      prepare: opened,
    }),
    s('close-inspector', lessonText('historySearch', 'closeInspectorTitle'), lessonText('historySearch', 'closeInspectorDescription'), c('inspector-toggle'), {
      prepare: opened,
      completion: element(`${c('inspector-toggle')}[aria-expanded="false"]`),
    }),
    s('fields', lessonText('historySearch', 'fieldsTitle'), lessonText('historySearch', 'fieldsDescription'), scope, { prepare: seed() }),
    s('query', lessonText('historySearch', 'queryTitle'), lessonText('historySearch', 'queryDescription'), query, {
      prepare: seed(),
      completion: value(query, 'feat', 'all', 'feat', 2),
    }),
    s('matches', lessonText('historySearch', 'matchesTitle'), lessonText('historySearch', 'matchesDescription'), c('commit-search-results'), {
      prepare: seed('all', pair('feat'), 2),
    }),
    s('uppercase', lessonText('historySearch', 'uppercaseTitle'), lessonText('historySearch', 'uppercaseDescription'), query, {
      prepare: seed('all', pair('feat'), 2),
      completion: value(query, 'FEAT', 'all', 'FEAT', 2),
    }),
    s('next', lessonText('historySearch', 'nextTitle'), lessonText('historySearch', 'nextDescription'), c('commit-search-next'), {
      prepare: seed('all', pair('FEAT'), 2),
      completion: element(selected(2)),
    }),
    s('previous', lessonText('historySearch', 'previousTitle'), lessonText('historySearch', 'previousDescription'), c('commit-search-previous'), {
      prepare: seed('all', pair('FEAT'), 2, { selected: 2 }),
      completion: element(selected(4)),
    }),
    s('wrap', lessonText('historySearch', 'wrapTitle'), lessonText('historySearch', 'wrapDescription'), c('commit-search-previous'), {
      prepare: seed('all', pair('FEAT'), 2, { selected: 4 }),
      completion: element(selected(2)),
    }),
    s('clear-first', lessonText('historySearch', 'clearFirstTitle'), lessonText('historySearch', 'clearFirstDescription'), query, {
      prepare: seed('all', pair('FEAT'), 2, { selected: 2 }),
      completion: value(query, '', 'all', '', 0),
    }),
    s('author-scope', lessonText('historySearch', 'authorScopeTitle'), lessonText('historySearch', 'authorScopeDescription'), scope, {
      prepare: seed(),
      completion: value(scope, 'author', 'author', '', 0),
    }),
    s('author-query', lessonText('historySearch', 'authorQueryTitle'), lessonText('historySearch', 'authorQueryDescription'), query, {
      prepare: seed('author'),
      completion: value(query, 'Sam', 'author', 'Sam', 2),
    }),
    s('author-lowercase', lessonText('historySearch', 'authorLowercaseTitle'), lessonText('historySearch', 'authorLowercaseDescription'), query, {
      prepare: seed('author', pair('Sam'), 2),
      completion: value(query, 'sam', 'author', 'sam', 2),
    }),
    s('message-scope', lessonText('historySearch', 'messageScopeTitle'), lessonText('historySearch', 'messageScopeDescription'), scope, {
      prepare: seed('author', pair('sam'), 2),
      completion: value(scope, 'subject', 'subject', 'sam', 0),
    }),
    s('empty', lessonText('historySearch', 'emptyTitle'), lessonText('historySearch', 'emptyDescription'), c('commit-search-results'), {
      prepare: seed('subject', pair('sam'), 0),
    }),
    s('message-query', lessonText('historySearch', 'messageQueryTitle'), lessonText('historySearch', 'messageQueryDescription'), query, {
      prepare: seed('subject', pair('sam'), 0),
      completion: value(query, 'docs', 'subject', 'docs', 1),
    }),
    s(
      'message-result',
      lessonText('historySearch', 'messageResultTitle'),
      lessonText('historySearch', 'messageResultDescription'),
      c('commit-search-results'),
      { prepare: seed('subject', pair('docs'), 1) },
    ),
    s('hash-scope', lessonText('historySearch', 'hashScopeTitle'), lessonText('historySearch', 'hashScopeDescription'), scope, {
      prepare: seed('subject', pair('docs'), 1),
      completion: value(scope, 'hash', 'hash', 'docs', 0),
    }),
    s('hash-query', lessonText('historySearch', 'hashQueryTitle'), lessonText('historySearch', 'hashQueryDescription'), query, {
      prepare: seed('hash', pair('docs'), 0),
      completion: value(query, hash(3).slice(0, 7), 'hash', hash(3).slice(0, 7), 1),
    }),
    s('hash-result', lessonText('historySearch', 'hashResultTitle'), lessonText('historySearch', 'hashResultDescription'), c('commit-search-results'), {
      prepare: seed('hash', pair(hash(3).slice(0, 7)), 1),
    }),
    s('refs-scope', lessonText('historySearch', 'refsScopeTitle'), lessonText('historySearch', 'refsScopeDescription'), scope, {
      prepare: seed('hash', pair(hash(3).slice(0, 7)), 1),
      completion: value(scope, 'refs', 'refs', hash(3).slice(0, 7), 0),
    }),
    s('tag-query', lessonText('historySearch', 'tagQueryTitle'), lessonText('historySearch', 'tagQueryDescription'), query, {
      prepare: seed('refs', pair(hash(3).slice(0, 7)), 0),
      completion: value(query, 'v1.0.0', 'refs', 'v1.0.0', 1),
    }),
    s('tag-result', lessonText('historySearch', 'tagResultTitle'), lessonText('historySearch', 'tagResultDescription'), c('commit-search-results'), {
      prepare: seed('refs', pair('v1.0.0'), 1),
    }),
    s('branch-query', lessonText('historySearch', 'branchQueryTitle'), lessonText('historySearch', 'branchQueryDescription'), query, {
      prepare: seed('refs', pair('v1.0.0'), 1),
      completion: value(query, 'main', 'refs', 'main', 1),
    }),
    s('all-scope', lessonText('historySearch', 'allScopeTitle'), lessonText('historySearch', 'allScopeDescription'), scope, {
      prepare: seed('refs', pair('main'), 1),
      completion: value(scope, 'all', 'all', 'main', 1),
    }),
    s('clear', lessonText('historySearch', 'clearTitle'), lessonText('historySearch', 'clearDescription'), query, {
      prepare: seed('all', pair('main'), 1),
      completion: value(query, '', 'all', '', 0),
    }),
    s('open-inspector', lessonText('historySearch', 'openInspectorTitle'), lessonText('historySearch', 'openInspectorDescription'), c('inspector-toggle'), {
      prepare: seed(),
      completion: element(`${c('inspector-toggle')}[aria-expanded="true"]`),
    }),
    s('finish', lessonText('historySearch', 'finishTitle'), lessonText('historySearch', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: seed('all', ['', ''], 0, { inspector: true }),
    }),
  ],
};
