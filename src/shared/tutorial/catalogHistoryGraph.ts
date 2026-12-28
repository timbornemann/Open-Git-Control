import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  commitInspectorClosed,
  historyStep as s,
  historyRecipe as seed,
  graphRow as row,
  commitPanel as panel,
  commitFile as file,
  historyViewer as viewer,
  fileTab as tab,
  c,
  element,
} from './historyLessonHelpers';
export const TUTORIAL_HISTORY_GRAPH: TutorialChapter = {
  id: 'history',
  section: 'repo',
  title: lessonText('historyGraph', 'historyTitle'),
  description: lessonText('historyGraph', 'historyDescription'),
  question: lessonText('historyGraph', 'historyQuestion'),
  keywords: tutorialKeywords(lessonText('historyGraph', 'historyKeywords')),
  steps: [
    s('overview', lessonText('historyGraph', 'overviewTitle'), lessonText('historyGraph', 'overviewDescription'), '[data-tutorial="graph"]', {
      continue: false,
      prepare: seed(),
    }),
    s('hash', lessonText('historyGraph', 'hashTitle'), lessonText('historyGraph', 'hashDescription'), `${row(4)} .commit-hash`, { prepare: seed() }),
    s('subject', lessonText('historyGraph', 'subjectTitle'), lessonText('historyGraph', 'subjectDescription'), `${row(4)} .commit-subject`, {
      prepare: seed(),
    }),
    s('author', lessonText('historyGraph', 'authorTitle'), lessonText('historyGraph', 'authorDescription'), `${row(4)} .commit-author`, { prepare: seed() }),
    s('date', lessonText('historyGraph', 'dateTitle'), lessonText('historyGraph', 'dateDescription'), `${row(4)} .commit-date`, { prepare: seed() }),
    s('references', lessonText('historyGraph', 'referencesTitle'), lessonText('historyGraph', 'referencesDescription'), `${row(4)} .commit-refs`, {
      prepare: seed(),
    }),
    s('statistics', lessonText('historyGraph', 'statisticsTitle'), lessonText('historyGraph', 'statisticsDescription'), `${row(4)} .commit-stats`, {
      prepare: seed(),
    }),
    s('graph', lessonText('historyGraph', 'graphTitle'), lessonText('historyGraph', 'graphDescription'), `${row(4)} .commit-subject`, {
      prepare: seed(),
      completion: element(`${panel(4)} ${file()}`),
    }),
    s(
      'description',
      lessonText('historyGraph', 'descriptionTitle'),
      lessonText('historyGraph', 'descriptionDescription'),
      `${panel(4)} .commit-details-description`,
      { prepare: seed({ commit: 4 }) },
    ),
    s(
      'changed-files',
      lessonText('historyGraph', 'changedFilesTitle'),
      lessonText('historyGraph', 'changedFilesDescription'),
      `${panel(4)} .commit-details-files`,
      { prepare: seed({ commit: 4 }) },
    ),
    s('file-status', lessonText('historyGraph', 'fileStatusTitle'), lessonText('historyGraph', 'fileStatusDescription'), `${panel(4)} ${file()}`, {
      prepare: seed({ commit: 4 }),
    }),
    s('diff', lessonText('historyGraph', 'diffTitle'), lessonText('historyGraph', 'diffDescription'), `${panel(4)} ${file()}`, {
      prepare: seed({ commit: 4 }),
      completion: element(`${viewer(4)}[data-tab="diff"] .file-viewer-diff`),
    }),
    s('source', lessonText('historyGraph', 'sourceTitle'), lessonText('historyGraph', 'sourceDescription'), c('file-source'), {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
    }),
    s('removed', lessonText('historyGraph', 'removedTitle'), lessonText('historyGraph', 'removedDescription'), '.file-viewer-diff .del .diff-code', {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
    }),
    s('added', lessonText('historyGraph', 'addedTitle'), lessonText('historyGraph', 'addedDescription'), '.file-viewer-diff .add .diff-code', {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
    }),
    s('text', lessonText('historyGraph', 'textTitle'), lessonText('historyGraph', 'textDescription'), tab('text'), {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
      completion: element(`${viewer(4)}[data-tab="text"] .cm-content[contenteditable="false"]`),
    }),
    s('read-only', lessonText('historyGraph', 'readOnlyTitle'), lessonText('historyGraph', 'readOnlyDescription'), `${viewer(4)} .cm-content`, {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'text' }),
    }),
    s('close-file', lessonText('historyGraph', 'closeFileTitle'), lessonText('historyGraph', 'closeFileDescription'), c('close-file'), {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'text' }),
      completion: { kind: 'all', conditions: [{ kind: 'absent', selector: '.file-viewer' }, element(panel(4))] },
    }),
    s('root', lessonText('historyGraph', 'rootTitle'), lessonText('historyGraph', 'rootDescription'), `${row(1)} .commit-subject`, {
      prepare: seed(),
      completion: element(`${panel(1)} ${file('LICENSE')}`),
    }),
    s('root-files', lessonText('historyGraph', 'rootFilesTitle'), lessonText('historyGraph', 'rootFilesDescription'), `${panel(1)} .commit-details-files`, {
      prepare: seed({ commit: 1 }),
    }),
    s('root-diff', lessonText('historyGraph', 'rootDiffTitle'), lessonText('historyGraph', 'rootDiffDescription'), `${panel(1)} ${file()}`, {
      prepare: seed({ commit: 1 }),
      completion: element(`${viewer(1)} .file-viewer-diff .add .diff-code`),
    }),
    s('close-root', lessonText('historyGraph', 'closeRootTitle'), lessonText('historyGraph', 'closeRootDescription'), c('close-inspector'), {
      prepare: seed({ commit: 1, file: 'README.md', tab: 'diff' }),
      completion: commitInspectorClosed,
    }),
    s('files', lessonText('historyGraph', 'filesTitle'), lessonText('historyGraph', 'filesDescription'), c('open-files'), {
      prepare: seed(),
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('historyGraph', 'finishTitle'), lessonText('historyGraph', 'finishDescription'), '[data-tutorial="graph"]', { prepare: seed() }),
  ],
};
