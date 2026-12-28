import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialStep } from './types';
import {
  commitInspectorClosed,
  historyStep as s,
  historyRecipe as recipe,
  historySeed as versions,
  historyTreeRecipe as tree,
  blameLine as line,
  commitPanel as panel,
  commitFile as file,
  graphRow as row,
  historyViewer as viewer,
  fileTab as tab,
  fileRow,
  c,
  element,
} from './historyLessonHelpers';
const seed = (options: Parameters<typeof recipe>[0] = {}) => recipe({ ...options, work: 'work', index: 'index' });
const data = () => versions('work', 'index');
const side = panel(4);
const origin = `${line(1, 1, side)} .file-blame-line__commit`;
const back = (): TutorialStep['prepare'] => {
  const base = seed({ commit: 4, file: 'README.md', tab: 'blame', sideTab: 'blame' });
  return { ...base, actions: [...base.actions!, { click: origin }, { waitFor: viewer(1) }], ready: `${viewer(1)}[data-tab="diff"]` };
};
const stagedFile = `${c('staged-files')} .staging-file-row[aria-label="README.md"]`;
export const TUTORIAL_HISTORY_SOURCES: TutorialChapter = {
  id: 'history-sources',
  section: 'repo',
  title: lessonText('historySources', 'historySourcesTitle'),
  description: lessonText('historySources', 'historySourcesDescription'),
  question: lessonText('historySources', 'historySourcesQuestion'),
  keywords: tutorialKeywords(lessonText('historySources', 'historySourcesKeywords')),
  steps: [
    s('overview', lessonText('historySources', 'overviewTitle'), lessonText('historySources', 'overviewDescription'), c('staging'), {
      continue: false,
      prepare: data(),
    }),
    s('open-tree', lessonText('historySources', 'openTreeTitle'), lessonText('historySources', 'openTreeDescription'), c('open-files'), {
      prepare: data(),
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('open-working', lessonText('historySources', 'openWorkingTitle'), lessonText('historySources', 'openWorkingDescription'), fileRow(), {
      prepare: { ...tree(), ...data() },
      completion: element(viewer()),
    }),
    s('working-source', lessonText('historySources', 'workingSourceTitle'), lessonText('historySources', 'workingSourceDescription'), c('file-source'), {
      prepare: seed({ file: 'README.md', tab: 'text' }),
    }),
    s('working-blame', lessonText('historySources', 'workingBlameTitle'), lessonText('historySources', 'workingBlameDescription'), tab('blame'), {
      prepare: seed({ file: 'README.md', tab: 'text' }),
      completion: element(line(3, 0)),
    }),
    s(
      'working-content',
      lessonText('historySources', 'workingContentTitle'),
      lessonText('historySources', 'workingContentDescription'),
      `${line(3, 0)} .file-blame-line__content`,
      { prepare: seed({ file: 'README.md', tab: 'blame' }) },
    ),
    s('close-working', lessonText('historySources', 'closeWorkingTitle'), lessonText('historySources', 'closeWorkingDescription'), c('close-file'), {
      prepare: seed({ file: 'README.md', tab: 'blame' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('open-staging', lessonText('historySources', 'openStagingTitle'), lessonText('historySources', 'openStagingDescription'), c('open-staging'), {
      prepare: { ...tree(), ...data() },
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('open-index', lessonText('historySources', 'openIndexTitle'), lessonText('historySources', 'openIndexDescription'), stagedFile, {
      prepare: data(),
      completion: element(viewer('staged')),
    }),
    s('index-source', lessonText('historySources', 'indexSourceTitle'), lessonText('historySources', 'indexSourceDescription'), c('file-source'), {
      prepare: seed({ file: 'README.md', source: 'staged', tab: 'diff' }),
    }),
    s('index-text', lessonText('historySources', 'indexTextTitle'), lessonText('historySources', 'indexTextDescription'), tab('text'), {
      prepare: seed({ file: 'README.md', source: 'staged', tab: 'diff' }),
      completion: element(`${viewer('staged')}[data-tab="text"] .cm-content`),
    }),
    s('index-blame', lessonText('historySources', 'indexBlameTitle'), lessonText('historySources', 'indexBlameDescription'), tab('blame'), {
      prepare: seed({ file: 'README.md', source: 'staged', tab: 'text' }),
      completion: element(line(3, 0, viewer('staged'))),
    }),
    s(
      'index-content',
      lessonText('historySources', 'indexContentTitle'),
      lessonText('historySources', 'indexContentDescription'),
      `${line(3, 0)} .file-blame-line__content`,
      { prepare: seed({ file: 'README.md', source: 'staged', tab: 'blame' }) },
    ),
    s('close-index', lessonText('historySources', 'closeIndexTitle'), lessonText('historySources', 'closeIndexDescription'), c('close-file'), {
      prepare: seed({ file: 'README.md', source: 'staged', tab: 'blame' }),
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s(
      'select-commit',
      lessonText('historySources', 'selectCommitTitle'),
      lessonText('historySources', 'selectCommitDescription'),
      `${row(4)} .commit-subject`,
      { prepare: data(), completion: element(`${panel(4)} ${file()}`) },
    ),
    s(
      'open-commit-file',
      lessonText('historySources', 'openCommitFileTitle'),
      lessonText('historySources', 'openCommitFileDescription'),
      `${panel(4)} ${file()}`,
      { prepare: seed({ commit: 4 }), completion: element(viewer(4)) },
    ),
    s('commit-blame', lessonText('historySources', 'commitBlameTitle'), lessonText('historySources', 'commitBlameDescription'), tab('blame'), {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
      completion: element(line(3, 4)),
    }),
    s('detailed', lessonText('historySources', 'detailedTitle'), lessonText('historySources', 'detailedDescription'), `${side} [data-detail-tab="blame"]`, {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'blame', sideTab: 'history' }),
      completion: element(`${line(1, 1, side)} .file-blame-line__author`),
    }),
    s(
      'author',
      lessonText('historySources', 'authorTitle'),
      lessonText('historySources', 'authorDescription'),
      `${line(1, 1, side)} .file-blame-line__author`,
      { prepare: seed({ commit: 4, file: 'README.md', tab: 'blame', sideTab: 'blame' }) },
    ),
    s('date', lessonText('historySources', 'dateTitle'), lessonText('historySources', 'dateDescription'), `${line(1, 1, side)} .file-blame-line__date`, {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'blame', sideTab: 'blame' }),
    }),
    s('origin', lessonText('historySources', 'originTitle'), lessonText('historySources', 'originDescription'), origin, {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'blame', sideTab: 'blame' }),
      completion: element(`${viewer(1)}[data-tab="diff"]`),
    }),
    s('back-purpose', lessonText('historySources', 'backPurposeTitle'), lessonText('historySources', 'backPurposeDescription'), c('back-inspector'), {
      prepare: back(),
    }),
    s('back', lessonText('historySources', 'backTitle'), lessonText('historySources', 'backDescription'), c('back-inspector'), {
      prepare: back(),
      completion: element(`${viewer(4)}[data-tab="diff"]`),
    }),
    s('close-file', lessonText('historySources', 'closeFileTitle'), lessonText('historySources', 'closeFileDescription'), c('close-inspector'), {
      prepare: seed({ commit: 4, file: 'README.md', tab: 'diff' }),
      completion: commitInspectorClosed,
    }),
    s('finish', lessonText('historySources', 'finishTitle'), lessonText('historySources', 'finishDescription'), c('staging'), { prepare: data() }),
  ].flatMap(withTextViewSteps({ 'open-working': 'README.md' })),
};
