import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  recoveryStep as s,
  recoveryRecipe as recipe,
  recoveryControl as c,
  recoveryEntry,
  recoveryDetail,
  recoveryList,
  recoveryNavigation,
  recoveryName,
  recoverySuccess,
} from './recoveryLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer, hash } from './historyLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
const invalidName = lessonText('recovery', 'value');
const missingQuery = lessonText('recovery', 'missingQuery');
const opened = { open: true };
const selected = { open: true, selected: true };
const named = { ...selected, name: recoveryName };
const created = { ...named, created: true };
const graph = { ...created, graph: true };
const commit = { ...graph, commit: true };
const file = { ...commit, file: true };
export const TUTORIAL_RECOVERY: TutorialChapter = {
  id: 'recovery',
  section: 'repo',
  title: lessonText('recovery', 'recoveryTitle'),
  description: lessonText('recovery', 'recoveryDescription'),
  question: lessonText('recovery', 'recoveryQuestion'),
  keywords: tutorialKeywords(lessonText('recovery', 'recoveryKeywords')),
  steps: [
    s('scope', lessonText('recovery', 'scopeTitle'), lessonText('recovery', 'scopeDescription'), '[data-tutorial="graph"]', { prepare: recipe() }),
    s('current', lessonText('recovery', 'currentTitle'), lessonText('recovery', 'currentDescription'), mergeHead(2), { prepare: recipe() }),
    s('find', lessonText('recovery', 'findTitle'), lessonText('recovery', 'findDescription'), recoveryNavigation, {
      prepare: recipe(),
      completion: element(recoveryList(5)),
    }),
    s('history', lessonText('recovery', 'historyTitle'), lessonText('recovery', 'historyDescription'), c('list'), { prepare: recipe(opened) }),
    s('refresh', lessonText('recovery', 'refreshTitle'), lessonText('recovery', 'refreshDescription'), c('refresh'), { prepare: recipe(opened) }),
    s('types', lessonText('recovery', 'typesTitle'), lessonText('recovery', 'typesDescription'), recoveryEntry(2, 'reset'), { prepare: recipe(opened) }),
    s('search-purpose', lessonText('recovery', 'searchPurposeTitle'), lessonText('recovery', 'searchPurposeDescription'), c('search'), {
      prepare: recipe(opened),
    }),
    s('search', lessonText('recovery', 'searchTitle'), lessonText('recovery', 'searchDescription'), c('search'), {
      prepare: recipe(opened),
      completion: { kind: 'all', conditions: [{ kind: 'value', selector: c('search'), value: ['feat:', 'feat:'] }, element(recoveryList(2))] },
    }),
    s('matches', lessonText('recovery', 'matchesTitle'), lessonText('recovery', 'matchesDescription'), c('list'), {
      prepare: recipe({ ...opened, query: 'feat:' }),
    }),
    s('compare-second', lessonText('recovery', 'compareSecondTitle'), lessonText('recovery', 'compareSecondDescription'), recoveryEntry(2), {
      prepare: recipe({ ...opened, query: 'feat:' }),
      completion: element(recoveryDetail(2)),
    }),
    s('choose', lessonText('recovery', 'chooseTitle'), lessonText('recovery', 'chooseDescription'), recoveryEntry(4), {
      prepare: recipe({ ...opened, query: 'feat:', selected: 2 }),
      completion: element(recoveryDetail(4)),
    }),
    s('selection', lessonText('recovery', 'selectionTitle'), lessonText('recovery', 'selectionDescription'), '.recovery-center__selection-meta', {
      prepare: recipe(selected),
    }),
    s('details', lessonText('recovery', 'detailsTitle'), lessonText('recovery', 'detailsDescription'), c('git-details') + ' > summary', {
      prepare: recipe(selected),
      gesture: 'enter',
      completion: element(c('git-details') + '[open]'),
    }),
    s('reference', lessonText('recovery', 'referenceTitle'), lessonText('recovery', 'referenceDescription'), c('reference'), {
      prepare: recipe({ ...selected, details: true }),
    }),
    s('hash', lessonText('recovery', 'hashTitle'), lessonText('recovery', 'hashDescription'), c('full-hash'), {
      prepare: recipe({ ...selected, details: true }),
    }),
    s('git-action', lessonText('recovery', 'gitActionTitle'), lessonText('recovery', 'gitActionDescription'), c('git-action'), {
      prepare: recipe({ ...selected, details: true }),
    }),
    s('close-details', lessonText('recovery', 'closeDetailsTitle'), lessonText('recovery', 'closeDetailsDescription'), c('git-details') + ' > summary', {
      prepare: recipe({ ...selected, details: true }),
      gesture: 'enter',
      completion: element(c('git-details') + ':not([open])'),
    }),
    s('clear-search', lessonText('recovery', 'clearSearchTitle'), lessonText('recovery', 'clearSearchDescription'), c('clear-search'), {
      prepare: recipe({ ...selected, query: 'feat:' }),
      completion: { kind: 'all', conditions: [{ kind: 'value', selector: c('search'), value: ['', ''] }, element(recoveryList(5))] },
    }),
    s('missing', lessonText('recovery', 'missingTitle'), lessonText('recovery', 'missingDescription', { query: missingQuery }), c('search'), {
      prepare: recipe(selected),
      completion: {
        kind: 'all',
        conditions: [{ kind: 'value', selector: c('search'), value: missingQuery }, element(recoveryList(0))],
      },
    }),
    s('empty', lessonText('recovery', 'emptyTitle'), lessonText('recovery', 'emptyDescription'), '.recovery-center__history-list .recovery-center__empty', {
      prepare: recipe({ ...opened, query: missingQuery }),
    }),
    s('show-all', lessonText('recovery', 'showAllTitle'), lessonText('recovery', 'showAllDescription'), c('show-all'), {
      prepare: recipe({ ...opened, query: missingQuery }),
      completion: element(recoveryList(5)),
    }),
    s('hash-search', lessonText('recovery', 'hashSearchTitle'), lessonText('recovery', 'hashSearchDescription', { hash: hash(4).slice(0, 7) }), c('search'), {
      prepare: recipe(opened),
      completion: {
        kind: 'all',
        conditions: [{ kind: 'value', selector: c('search'), value: [hash(4).slice(0, 7), hash(4).slice(0, 7)] }, element(recoveryList(1))],
      },
    }),
    s('select-again', lessonText('recovery', 'selectAgainTitle'), lessonText('recovery', 'selectAgainDescription'), recoveryEntry(4), {
      prepare: recipe({ ...opened, query: hash(4).slice(0, 7) }),
    }),
    s('branch-purpose', lessonText('recovery', 'branchPurposeTitle'), lessonText('recovery', 'branchPurposeDescription'), c('branch-purpose'), {
      prepare: recipe(selected),
    }),
    s(
      'default-name',
      lessonText('recovery', 'defaultNameTitle'),
      lessonText('recovery', 'defaultNameDescription', { hash: hash(4).slice(0, 7) }),
      c('branch-name'),
      { prepare: recipe(selected) },
    ),
    s('empty-name', lessonText('recovery', 'emptyNameTitle'), lessonText('recovery', 'emptyNameDescription'), c('branch-name'), {
      prepare: recipe(selected),
      completion: { kind: 'value', selector: c('branch-name'), value: ['', ''] },
    }),
    s('empty-name-blocked', lessonText('recovery', 'emptyNameBlockedTitle'), lessonText('recovery', 'emptyNameBlockedDescription'), c('create-branch'), {
      prepare: recipe({ ...selected, name: '' }),
    }),
    s('invalid-name', lessonText('recovery', 'invalidNameTitle'), lessonText('recovery', 'invalidNameDescription', { name: invalidName }), c('branch-name'), {
      prepare: recipe({ ...selected, name: '' }),
      completion: { kind: 'value', selector: c('branch-name'), value: invalidName },
    }),
    s('name', lessonText('recovery', 'nameTitle'), lessonText('recovery', 'nameDescription'), c('branch-name'), {
      prepare: recipe({ ...selected, name: invalidName }),
      completion: { kind: 'value', selector: c('branch-name'), value: [recoveryName, recoveryName] },
    }),
    s('preview', lessonText('recovery', 'previewTitle'), lessonText('recovery', 'previewDescription'), c('branch-preview'), { prepare: recipe(named) }),
    s('restore', lessonText('recovery', 'restoreTitle'), lessonText('recovery', 'restoreDescription'), c('create-branch'), {
      prepare: recipe(named),
      completion: { kind: 'text', selector: '.recovery-center__notice--success p', value: recoverySuccess },
    }),
    s('saved-only', lessonText('recovery', 'savedOnlyTitle'), lessonText('recovery', 'savedOnlyDescription'), c('commit-note'), { prepare: recipe(created) }),
    s('return', lessonText('recovery', 'returnTitle'), lessonText('recovery', 'returnDescription'), '[data-tutorial="close-recovery"]', {
      prepare: recipe(created),
      completion: element(mergeHead(4)),
    }),
    s('recovered-head', lessonText('recovery', 'recoveredHeadTitle'), lessonText('recovery', 'recoveredHeadDescription'), mergeHead(4), {
      prepare: recipe(graph),
    }),
    s('main-preserved', lessonText('recovery', 'mainPreservedTitle'), lessonText('recovery', 'mainPreservedDescription'), graphRow(2) + ' .commit-refs', {
      prepare: recipe(graph),
    }),
    s('inspector', lessonText('recovery', 'inspectorTitle'), lessonText('recovery', 'inspectorDescription'), branchControl('inspector-toggle'), {
      prepare: recipe(graph),
      completion: element(branchControl('inspector-toggle') + '[aria-expanded="true"]'),
    }),
    s('select-result', lessonText('recovery', 'selectResultTitle'), lessonText('recovery', 'selectResultDescription'), graphRow(4), {
      prepare: { ...recipe(graph), actions: [...recipe(graph).actions!, { expand: branchControl('inspector-toggle') }] },
      completion: element(commitPanel(4)),
    }),
    s('open-file', lessonText('recovery', 'openFileTitle'), lessonText('recovery', 'openFileDescription'), commitPanel(4) + ' ' + commitFile(), {
      prepare: recipe(commit),
      completion: element(historyViewer(4)),
    }),
    s('diff', lessonText('recovery', 'diffTitle'), lessonText('recovery', 'diffDescription'), historyViewer(4), { prepare: recipe(file) }),
    s('close-file', lessonText('recovery', 'closeFileTitle'), lessonText('recovery', 'closeFileDescription'), fileControl('close-file'), {
      prepare: recipe(file),
      completion: { kind: 'absent', selector: historyViewer(4) },
    }),
    s('finish', lessonText('recovery', 'finishTitle'), lessonText('recovery', 'finishDescription'), mergeHead(4), { prepare: recipe(graph) }),
  ],
};
