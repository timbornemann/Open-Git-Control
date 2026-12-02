import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  s,
  lineHistoryRecipe as seed,
  lineHistoryState as state,
  lineHistoryValue as value,
  invalidLineAttempt,
  forensicRecipe,
  result,
  c,
  element,
  viewer,
} from './lineHistoryLessonHelpers';
import { commitSearchRecipe } from './commitSearchLessonHelpers';
const start = c('forensic-start'),
  end = c('forensic-end'),
  run = c('forensic-run');
const greeting = { start: '3', end: '3' };
const full = { start: '1', end: '4' };
const reversed = { start: '2', end: '1' };
const source = { path: 'src/app.ts', start: '1', end: '1' };
export const TUTORIAL_FORENSIC_LINES: TutorialChapter = {
  id: 'history-forensic-lines',
  section: 'repo',
  title: lessonText('forensicLines', 'historyForensicLinesTitle'),
  description: lessonText('forensicLines', 'historyForensicLinesDescription'),
  question: lessonText('forensicLines', 'historyForensicLinesQuestion'),
  keywords: tutorialKeywords(lessonText('forensicLines', 'historyForensicLinesKeywords')),
  steps: [
    s('overview', lessonText('forensicLines', 'overviewTitle'), lessonText('forensicLines', 'overviewDescription'), c('commit-search-mode'), {
      continue: false,
      prepare: commitSearchRecipe(),
    }),
    s('open', lessonText('forensicLines', 'openTitle'), lessonText('forensicLines', 'openDescription'), c('commit-search-mode'), {
      prepare: commitSearchRecipe(),
      completion: {
        kind: 'all',
        conditions: [element(`${c('forensic-search')}[data-active="true"]`), { kind: 'value', selector: c('forensic-view'), value: ['forensic', 'forensic'] }],
      },
    }),
    s('kind', lessonText('forensicLines', 'kindTitle'), lessonText('forensicLines', 'kindDescription'), c('forensic-kind'), {
      prepare: forensicRecipe({ path: '', term: ['', ''] }),
      completion: { kind: 'all', conditions: [{ kind: 'value', selector: c('forensic-kind'), value: ['line', 'line'] }, element(start)] },
    }),
    s('path', lessonText('forensicLines', 'pathTitle'), lessonText('forensicLines', 'pathDescription'), c('forensic-path'), {
      prepare: seed({ path: '' }),
      completion: value(c('forensic-path'), 'README.md'),
    }),
    s('start', lessonText('forensicLines', 'startTitle'), lessonText('forensicLines', 'startDescription'), start, { prepare: seed() }),
    s('end', lessonText('forensicLines', 'endTitle'), lessonText('forensicLines', 'endDescription'), end, { prepare: seed() }),
    s('run-heading', lessonText('forensicLines', 'runHeadingTitle'), lessonText('forensicLines', 'runHeadingDescription'), run, {
      prepare: seed(),
      completion: element(state(1)),
    }),
    s('heading-result', lessonText('forensicLines', 'headingResultTitle'), lessonText('forensicLines', 'headingResultDescription'), result(1), {
      prepare: seed({ run: 1 }),
    }),
    s('greeting-start', lessonText('forensicLines', 'greetingStartTitle'), lessonText('forensicLines', 'greetingStartDescription'), start, {
      prepare: seed({ run: 1 }),
      completion: value(start, '3'),
    }),
    s('greeting-end', lessonText('forensicLines', 'greetingEndTitle'), lessonText('forensicLines', 'greetingEndDescription'), end, {
      prepare: seed({ start: '3' }),
      completion: value(end, '3'),
    }),
    s('run-greeting', lessonText('forensicLines', 'runGreetingTitle'), lessonText('forensicLines', 'runGreetingDescription'), run, {
      prepare: seed(greeting),
      completion: element(state(3)),
    }),
    s('earlier-versions', lessonText('forensicLines', 'earlierVersionsTitle'), lessonText('forensicLines', 'earlierVersionsDescription'), result(3), {
      prepare: seed({ ...greeting, run: 3 }),
    }),
    s(
      'open-earlier',
      lessonText('forensicLines', 'openEarlierTitle'),
      lessonText('forensicLines', 'openEarlierDescription'),
      `${result(3)} ${c('forensic-diff')}`,
      { prepare: seed({ ...greeting, run: 3 }), completion: element(`${viewer(3)} .file-viewer-diff .add .diff-code`) },
    ),
    s(
      'historical-content',
      lessonText('forensicLines', 'historicalContentTitle'),
      lessonText('forensicLines', 'historicalContentDescription'),
      '.file-viewer-diff .add .diff-code',
      { prepare: seed({ ...greeting, run: 3, diff: 3 }) },
    ),
    s('close-diff', lessonText('forensicLines', 'closeDiffTitle'), lessonText('forensicLines', 'closeDiffDescription'), c('close-file'), {
      prepare: seed({ ...greeting, run: 3, diff: 3 }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('full-start', lessonText('forensicLines', 'fullStartTitle'), lessonText('forensicLines', 'fullStartDescription'), start, {
      prepare: seed({ ...greeting, run: 3 }),
      completion: value(start, '1'),
    }),
    s('full-end', lessonText('forensicLines', 'fullEndTitle'), lessonText('forensicLines', 'fullEndDescription'), end, {
      prepare: seed({ start: '1', end: '3' }),
      completion: value(end, '4'),
    }),
    s('run-full', lessonText('forensicLines', 'runFullTitle'), lessonText('forensicLines', 'runFullDescription'), run, {
      prepare: seed(full),
      completion: element(state(4)),
    }),
    s('reversed-start', lessonText('forensicLines', 'reversedStartTitle'), lessonText('forensicLines', 'reversedStartDescription'), start, {
      prepare: seed({ ...full, run: 4 }),
      completion: value(start, '2'),
    }),
    s('reversed-end', lessonText('forensicLines', 'reversedEndTitle'), lessonText('forensicLines', 'reversedEndDescription'), end, {
      prepare: seed({ start: '2', end: '4' }),
      completion: value(end, '1'),
    }),
    s('run-invalid', lessonText('forensicLines', 'runInvalidTitle'), lessonText('forensicLines', 'runInvalidDescription'), run, {
      prepare: seed(reversed),
      completion: invalidLineAttempt,
    }),
    s('correct-start', lessonText('forensicLines', 'correctStartTitle'), lessonText('forensicLines', 'correctStartDescription'), start, {
      prepare: seed(reversed),
      completion: value(start, '1'),
    }),
    s('retry', lessonText('forensicLines', 'retryTitle'), lessonText('forensicLines', 'retryDescription'), run, {
      prepare: seed(),
      completion: element(state(1)),
    }),
    s('source-path', lessonText('forensicLines', 'sourcePathTitle'), lessonText('forensicLines', 'sourcePathDescription'), c('forensic-path'), {
      prepare: seed({ run: 1 }),
      completion: value(c('forensic-path'), 'src/app.ts'),
    }),
    s('run-source', lessonText('forensicLines', 'runSourceTitle'), lessonText('forensicLines', 'runSourceDescription'), run, {
      prepare: seed(source),
      completion: element(state(2)),
    }),
    s('fraction', lessonText('forensicLines', 'fractionTitle'), lessonText('forensicLines', 'fractionDescription'), start, {
      prepare: seed({ ...source, run: 2 }),
      completion: value(start, '1.5'),
    }),
    s('run-fraction', lessonText('forensicLines', 'runFractionTitle'), lessonText('forensicLines', 'runFractionDescription'), run, {
      prepare: seed({ ...source, start: '1.5' }),
      completion: invalidLineAttempt,
    }),
    s('correct-fraction', lessonText('forensicLines', 'correctFractionTitle'), lessonText('forensicLines', 'correctFractionDescription'), start, {
      prepare: seed({ ...source, start: '1.5' }),
      completion: value(start, '1'),
    }),
    s('retry-source', lessonText('forensicLines', 'retrySourceTitle'), lessonText('forensicLines', 'retrySourceDescription'), run, {
      prepare: seed(source),
      completion: element(state(2)),
    }),
    s('return', lessonText('forensicLines', 'returnTitle'), lessonText('forensicLines', 'returnDescription'), c('forensic-view'), {
      prepare: seed({ ...source, run: 2 }),
      completion: {
        kind: 'all',
        conditions: [element(c('commit-search-query')), { kind: 'value', selector: c('forensic-view'), value: ['commits', 'commits'] }],
      },
    }),
    s('finish', lessonText('forensicLines', 'finishTitle'), lessonText('forensicLines', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: commitSearchRecipe(),
    }),
  ],
};
