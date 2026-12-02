import { sourceGreeting } from './demoSourceExamples';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  forensicStep as s,
  forensicRecipe as seed,
  forensicState as state,
  forensicValue as value,
  forensicResult as result,
  overviewTerm,
  c,
  element,
  commitPanel as panel,
  commitFile as file,
  historyViewer as viewer,
  graphRow as row,
} from './forensicLessonHelpers';
import { commitSearchRecipe } from './commitSearchLessonHelpers';
const path = c('forensic-path'),
  query = c('forensic-query'),
  run = c('forensic-run');
const lowercase = lessonText('forensicString', 'lowercase');
const heading = ['# OGC-Lernprojekt', '# OGC-Lernprojekt'] as const;
const source = { path: 'src/app.ts', term: sourceGreeting };
export const TUTORIAL_FORENSIC_STRING: TutorialChapter = {
  id: 'history-forensic-string',
  section: 'repo',
  title: lessonText('forensicString', 'historyForensicStringTitle'),
  description: lessonText('forensicString', 'historyForensicStringDescription'),
  question: lessonText('forensicString', 'historyForensicStringQuestion'),
  keywords: tutorialKeywords(lessonText('forensicString', 'historyForensicStringKeywords')),
  steps: [
    s('overview', lessonText('forensicString', 'overviewTitle'), lessonText('forensicString', 'overviewDescription'), c('commit-search-mode'), {
      continue: false,
      prepare: commitSearchRecipe(),
    }),
    s('open', lessonText('forensicString', 'openTitle'), lessonText('forensicString', 'openDescription'), c('commit-search-mode'), {
      prepare: commitSearchRecipe(),
      completion: {
        kind: 'all',
        conditions: [element(`${c('forensic-search')}[data-active="true"]`), { kind: 'value', selector: c('forensic-view'), value: ['forensic', 'forensic'] }],
      },
    }),
    s('kind', lessonText('forensicString', 'kindTitle'), lessonText('forensicString', 'kindDescription'), c('forensic-kind'), {
      prepare: seed({ path: '', term: ['', ''] }),
    }),
    s('path', lessonText('forensicString', 'pathTitle'), lessonText('forensicString', 'pathDescription'), path, {
      prepare: seed({ path: '', term: ['', ''] }),
      completion: value(path, ['README.md', 'README.md']),
    }),
    s('query', lessonText('forensicString', 'queryTitle'), lessonText('forensicString', 'queryDescription'), query, {
      prepare: seed({ term: ['', ''] }),
      completion: value(query, overviewTerm),
    }),
    s('run', lessonText('forensicString', 'runTitle'), lessonText('forensicString', 'runDescription'), run, { prepare: seed(), completion: element(state(2)) }),
    s(
      'results',
      lessonText('forensicString', 'resultsTitle'),
      lessonText('forensicString', 'resultsDescription'),
      `${c('forensic-search')} [data-forensic-hash]`,
      { prepare: seed({ run: 2 }) },
    ),
    s('removed-result', lessonText('forensicString', 'removedResultTitle'), lessonText('forensicString', 'removedResultDescription'), `${result(4)} > span`, {
      prepare: seed({ run: 2 }),
    }),
    s('added-result', lessonText('forensicString', 'addedResultTitle'), lessonText('forensicString', 'addedResultDescription'), `${result(3)} > span`, {
      prepare: seed({ run: 2 }),
    }),
    s('open-diff', lessonText('forensicString', 'openDiffTitle'), lessonText('forensicString', 'openDiffDescription'), `${result(4)} ${c('forensic-diff')}`, {
      prepare: seed({ run: 2 }),
      completion: element(`${viewer(4)} .file-viewer-diff .del .diff-code`),
    }),
    s(
      'removed-text',
      lessonText('forensicString', 'removedTextTitle'),
      lessonText('forensicString', 'removedTextDescription'),
      '.file-viewer-diff .del .diff-code',
      { prepare: seed({ run: 2, diff: 4 }) },
    ),
    s('source', lessonText('forensicString', 'sourceTitle'), lessonText('forensicString', 'sourceDescription'), c('file-source'), {
      prepare: seed({ run: 2, diff: 4 }),
    }),
    s('close-diff', lessonText('forensicString', 'closeDiffTitle'), lessonText('forensicString', 'closeDiffDescription'), c('close-file'), {
      prepare: seed({ run: 2, diff: 4 }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('lowercase', lessonText('forensicString', 'lowercaseTitle'), lessonText('forensicString', 'lowercaseDescription'), query, {
      prepare: seed({ run: 2 }),
      completion: value(query, lowercase),
    }),
    s('run-lowercase', lessonText('forensicString', 'runLowercaseTitle'), lessonText('forensicString', 'runLowercaseDescription'), run, {
      prepare: seed({ term: lowercase }),
      completion: element(state(0)),
    }),
    s('no-matches', lessonText('forensicString', 'noMatchesTitle'), lessonText('forensicString', 'noMatchesDescription'), c('forensic-search'), {
      prepare: seed({ term: lowercase, run: 0 }),
    }),
    s('heading', lessonText('forensicString', 'headingTitle'), lessonText('forensicString', 'headingDescription'), query, {
      prepare: seed({ term: lowercase, run: 0 }),
      completion: value(query, heading),
    }),
    s('run-heading', lessonText('forensicString', 'runHeadingTitle'), lessonText('forensicString', 'runHeadingDescription'), run, {
      prepare: seed({ term: heading }),
      completion: element(state(1)),
    }),
    s('heading-result', lessonText('forensicString', 'headingResultTitle'), lessonText('forensicString', 'headingResultDescription'), result(1), {
      prepare: seed({ term: heading, run: 1 }),
    }),
    s('source-path', lessonText('forensicString', 'sourcePathTitle'), lessonText('forensicString', 'sourcePathDescription'), path, {
      prepare: seed({ term: heading, run: 1 }),
      completion: value(path, ['src/app.ts', 'src/app.ts']),
    }),
    s('prefix', lessonText('forensicString', 'prefixTitle'), lessonText('forensicString', 'prefixDescription'), query, {
      prepare: seed({ path: 'src/app.ts', term: heading }),
      completion: value(query, source.term),
    }),
    s('run-prefix', lessonText('forensicString', 'runPrefixTitle'), lessonText('forensicString', 'runPrefixDescription'), run, {
      prepare: seed(source),
      completion: element(state(1)),
    }),
    s('same-count', lessonText('forensicString', 'sameCountTitle'), lessonText('forensicString', 'sameCountDescription'), result(2), {
      prepare: seed({ ...source, run: 1 }),
    }),
    s(
      'select-commit',
      lessonText('forensicString', 'selectCommitTitle'),
      lessonText('forensicString', 'selectCommitDescription'),
      `${result(2)} ${c('forensic-commit')}`,
      { prepare: seed({ ...source, run: 1 }), completion: element(`${row(2)}[data-selected="true"]`) },
    ),
    s('open-inspector', lessonText('forensicString', 'openInspectorTitle'), lessonText('forensicString', 'openInspectorDescription'), c('inspector-toggle'), {
      prepare: seed({ ...source, run: 1, select: 2 }),
      completion: element(`${panel(2)} ${file('src/app.ts')}`),
    }),
    s(
      'open-source',
      lessonText('forensicString', 'openSourceTitle'),
      lessonText('forensicString', 'openSourceDescription'),
      `${panel(2)} ${file('src/app.ts')}`,
      {
        prepare: {
          ...seed({ ...source, run: 1, select: 2 }),
          actions: [...seed({ ...source, run: 1, select: 2 }).actions!, { expand: c('inspector-toggle') }],
          ready: `${panel(2)} ${file('src/app.ts')}`,
        },
        completion: element(`${viewer(2, 'src/app.ts')} .file-viewer-diff .add .diff-code`),
      },
    ),
    s('close-source', lessonText('forensicString', 'closeSourceTitle'), lessonText('forensicString', 'closeSourceDescription'), c('close-file'), {
      prepare: seed({ ...source, run: 1, select: 2, file: 'src/app.ts' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('return', lessonText('forensicString', 'returnTitle'), lessonText('forensicString', 'returnDescription'), c('forensic-view'), {
      prepare: seed({ ...source, run: 1 }),
      completion: {
        kind: 'all',
        conditions: [element(c('commit-search-query')), { kind: 'value', selector: c('forensic-view'), value: ['commits', 'commits'] }],
      },
    }),
    s('finish', lessonText('forensicString', 'finishTitle'), lessonText('forensicString', 'finishDescription'), '[data-tutorial="graph"]', {
      prepare: commitSearchRecipe(),
    }),
  ],
};
