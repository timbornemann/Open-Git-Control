import { sourceGreeting } from './demoSourceExamples';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  s,
  regexRecipe as seed,
  regexState as state,
  regexValue as value,
  invalidRegexAttempt,
  forensicRecipe,
  result,
  c,
  element,
  viewer,
} from './regexLessonHelpers';
import { commitSearchRecipe } from './commitSearchLessonHelpers';
const query = c('forensic-query'),
  run = c('forensic-run');
const anchor = '^export const greeting',
  removed = lessonText('forensicRegex', 'removedPattern'),
  current = lessonText('forensicRegex', 'currentPattern'),
  group = lessonText('forensicRegex', 'optionalPattern'),
  characters = lessonText('forensicRegex', 'characterPattern');
export const TUTORIAL_FORENSIC_REGEX: TutorialChapter = {
  id: 'history-forensic-regex',
  section: 'repo',
  title: lessonText('forensicRegex', 'historyForensicRegexTitle'),
  description: lessonText('forensicRegex', 'historyForensicRegexDescription'),
  question: lessonText('forensicRegex', 'historyForensicRegexQuestion'),
  keywords: tutorialKeywords(lessonText('forensicRegex', 'historyForensicRegexKeywords')),
  steps: [
    s('overview', lessonText('forensicRegex', 'overviewTitle'), lessonText('forensicRegex', 'overviewDescription'), c('commit-search-mode'), {
      continue: false,
      prepare: commitSearchRecipe(),
    }),
    s('open', lessonText('forensicRegex', 'openTitle'), lessonText('forensicRegex', 'openDescription'), c('commit-search-mode'), {
      prepare: commitSearchRecipe(),
      completion: {
        kind: 'all',
        conditions: [element(`${c('forensic-search')}[data-active="true"]`), { kind: 'value', selector: c('forensic-view'), value: ['forensic', 'forensic'] }],
      },
    }),
    s('kind', lessonText('forensicRegex', 'kindTitle'), lessonText('forensicRegex', 'kindDescription'), c('forensic-kind'), {
      prepare: forensicRecipe({ path: '', term: ['', ''] }),
      completion: {
        kind: 'all',
        conditions: [{ kind: 'value', selector: c('forensic-kind'), value: ['regex', 'regex'] }, element(`${c('forensic-search')}[data-search-mode="regex"]`)],
      },
    }),
    s('path', lessonText('forensicRegex', 'pathTitle'), lessonText('forensicRegex', 'pathDescription'), c('forensic-path'), {
      prepare: seed({ path: '', pattern: '' }),
      completion: value(c('forensic-path'), 'src/app.ts'),
    }),
    s('query', lessonText('forensicRegex', 'queryTitle'), lessonText('forensicRegex', 'queryDescription'), query, {
      prepare: seed({ pattern: '' }),
      completion: value(query, sourceGreeting),
    }),
    s('run', lessonText('forensicRegex', 'runTitle'), lessonText('forensicRegex', 'runDescription'), run, { prepare: seed(), completion: element(state(2)) }),
    s('changed-lines', lessonText('forensicRegex', 'changedLinesTitle'), lessonText('forensicRegex', 'changedLinesDescription'), result(4), {
      prepare: seed({ run: 2 }),
    }),
    s('count-difference', lessonText('forensicRegex', 'countDifferenceTitle'), lessonText('forensicRegex', 'countDifferenceDescription'), c('forensic-kind'), {
      prepare: seed({ run: 2 }),
    }),
    s('open-diff', lessonText('forensicRegex', 'openDiffTitle'), lessonText('forensicRegex', 'openDiffDescription'), `${result(4)} ${c('forensic-diff')}`, {
      prepare: seed({ run: 2 }),
      completion: element(`${viewer(4, 'src/app.ts')} .file-viewer-diff .del .diff-code`),
    }),
    s('before', lessonText('forensicRegex', 'beforeTitle'), lessonText('forensicRegex', 'beforeDescription'), '.file-viewer-diff .del .diff-code', {
      prepare: seed({ run: 2, diff: 4 }),
    }),
    s('after', lessonText('forensicRegex', 'afterTitle'), lessonText('forensicRegex', 'afterDescription'), '.file-viewer-diff .add .diff-code', {
      prepare: seed({ run: 2, diff: 4 }),
    }),
    s('close-diff', lessonText('forensicRegex', 'closeDiffTitle'), lessonText('forensicRegex', 'closeDiffDescription'), c('close-file'), {
      prepare: seed({ run: 2, diff: 4 }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('anchor', lessonText('forensicRegex', 'anchorTitle'), lessonText('forensicRegex', 'anchorDescription'), query, {
      prepare: seed({ run: 2 }),
      completion: value(query, anchor),
    }),
    s('run-anchor', lessonText('forensicRegex', 'runAnchorTitle'), lessonText('forensicRegex', 'runAnchorDescription'), run, {
      prepare: seed({ pattern: anchor }),
      completion: element(state(2)),
    }),
    s('anchor-result', lessonText('forensicRegex', 'anchorResultTitle'), lessonText('forensicRegex', 'anchorResultDescription'), result(4), {
      prepare: seed({ pattern: anchor, run: 2 }),
    }),
    s('removed-pattern', lessonText('forensicRegex', 'removedPatternTitle'), lessonText('forensicRegex', 'removedPatternDescription'), query, {
      prepare: seed({ pattern: anchor, run: 2 }),
      completion: value(query, removed),
    }),
    s('run-removed', lessonText('forensicRegex', 'runRemovedTitle'), lessonText('forensicRegex', 'runRemovedDescription'), run, {
      prepare: seed({ pattern: removed }),
      completion: element(state(2)),
    }),
    s('removed-result', lessonText('forensicRegex', 'removedResultTitle'), lessonText('forensicRegex', 'removedResultDescription'), result(4), {
      prepare: seed({ pattern: removed, run: 2 }),
    }),
    s('current-pattern', lessonText('forensicRegex', 'currentPatternTitle'), lessonText('forensicRegex', 'currentPatternDescription'), query, {
      prepare: seed({ pattern: removed, run: 2 }),
      completion: value(query, current),
    }),
    s('run-current', lessonText('forensicRegex', 'runCurrentTitle'), lessonText('forensicRegex', 'runCurrentDescription'), run, {
      prepare: seed({ pattern: current }),
      completion: element(state(1)),
    }),
    s('lowercase', lessonText('forensicRegex', 'lowercaseTitle'), lessonText('forensicRegex', 'lowercaseDescription'), query, {
      prepare: seed({ pattern: current, run: 1 }),
      completion: value(query, lessonText('forensicRegex', 'lowercasePattern')),
    }),
    s('run-empty', lessonText('forensicRegex', 'runEmptyTitle'), lessonText('forensicRegex', 'runEmptyDescription'), run, {
      prepare: seed({ pattern: lessonText('forensicRegex', 'lowercasePattern') }),
      completion: element(state(0)),
    }),
    s('empty', lessonText('forensicRegex', 'emptyTitle'), lessonText('forensicRegex', 'emptyDescription'), c('forensic-search'), {
      prepare: seed({ pattern: lessonText('forensicRegex', 'lowercasePattern'), run: 0 }),
    }),
    s('group', lessonText('forensicRegex', 'groupTitle'), lessonText('forensicRegex', 'groupDescription'), query, {
      prepare: seed({ pattern: lessonText('forensicRegex', 'lowercasePattern'), run: 0 }),
      completion: value(query, group),
    }),
    s('run-group', lessonText('forensicRegex', 'runGroupTitle'), lessonText('forensicRegex', 'runGroupDescription'), run, {
      prepare: seed({ pattern: group }),
      completion: element(state(2)),
    }),
    s('optional', lessonText('forensicRegex', 'optionalTitle'), lessonText('forensicRegex', 'optionalDescription'), result(2), {
      prepare: seed({ pattern: group, run: 2 }),
    }),
    s('invalid', lessonText('forensicRegex', 'invalidTitle'), lessonText('forensicRegex', 'invalidDescription'), query, {
      prepare: seed({ pattern: group, run: 2 }),
      completion: value(query, '['),
    }),
    s('run-invalid', lessonText('forensicRegex', 'runInvalidTitle'), lessonText('forensicRegex', 'runInvalidDescription'), run, {
      prepare: seed({ pattern: '[' }),
      completion: invalidRegexAttempt,
    }),
    s('correct', lessonText('forensicRegex', 'correctTitle'), lessonText('forensicRegex', 'correctDescription'), query, {
      prepare: seed({ pattern: '[' }),
      completion: value(query, characters),
    }),
    s('retry', lessonText('forensicRegex', 'retryTitle'), lessonText('forensicRegex', 'retryDescription'), run, {
      prepare: seed({ pattern: characters }),
      completion: element(state(1)),
    }),
    s('character-class', lessonText('forensicRegex', 'characterClassTitle'), lessonText('forensicRegex', 'characterClassDescription'), result(4), {
      prepare: seed({ pattern: characters, run: 1 }),
    }),
    s('return', lessonText('forensicRegex', 'returnTitle'), lessonText('forensicRegex', 'returnDescription'), c('forensic-view'), {
      prepare: seed({ pattern: characters, run: 1 }),
      completion: {
        kind: 'all',
        conditions: [element(c('commit-search-query')), { kind: 'value', selector: c('forensic-view'), value: ['commits', 'commits'] }],
      },
    }),
    s('finish', lessonText('forensicRegex', 'finishTitle'), lessonText('forensicRegex', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: commitSearchRecipe(),
    }),
  ],
};
