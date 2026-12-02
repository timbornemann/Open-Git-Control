import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { tagStep as s, tagRecipe as seed, tagPanel as panel, tagToggle as toggle, tagControl as c, tagRow as row, element, value } from './tagLessonHelpers';
import { branchControl } from './branchLessonHelpers';
import { graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { fileControl, fileTab } from './fileLessonHelpers';
const missingQuery = lessonText('tagsNavigation', 'missingQuery');
export const TUTORIAL_TAGS_NAVIGATION: TutorialChapter = {
  id: 'tags-navigation',
  section: 'repo',
  title: lessonText('tagsNavigation', 'tagsNavigationTitle'),
  description: lessonText('tagsNavigation', 'tagsNavigationDescription'),
  question: lessonText('tagsNavigation', 'tagsNavigationQuestion'),
  keywords: tutorialKeywords(lessonText('tagsNavigation', 'tagsNavigationKeywords')),
  steps: [
    s('overview', lessonText('tagsNavigation', 'overviewTitle'), lessonText('tagsNavigation', 'overviewDescription'), branchControl('sidebar-toggle'), {
      continue: false,
      prepare: seed({ sidebarCollapsed: true, collapsed: true }),
    }),
    s('sidebar', lessonText('tagsNavigation', 'sidebarTitle'), lessonText('tagsNavigation', 'sidebarDescription'), branchControl('sidebar-toggle'), {
      prepare: seed({ sidebarCollapsed: true, collapsed: true }),
      completion: element(panel),
    }),
    s('expand', lessonText('tagsNavigation', 'expandTitle'), lessonText('tagsNavigation', 'expandDescription'), toggle, {
      prepare: seed({ collapsed: true }),
      completion: element(toggle + '[aria-expanded="true"]'),
    }),
    s('card', lessonText('tagsNavigation', 'cardTitle'), lessonText('tagsNavigation', 'cardDescription'), panel, { prepare: seed() }),
    s('filter', lessonText('tagsNavigation', 'filterTitle'), lessonText('tagsNavigation', 'filterDescription'), c('filter'), {
      prepare: seed(),
      completion: value(c('filter'), 'V1.0'),
    }),
    s('match', lessonText('tagsNavigation', 'matchTitle'), lessonText('tagsNavigation', 'matchDescription'), row('v1.0.0'), {
      prepare: seed({ query: 'V1.0' }),
    }),
    s('missing', lessonText('tagsNavigation', 'missingTitle'), lessonText('tagsNavigation', 'missingDescription', { query: missingQuery }), c('filter'), {
      prepare: seed({ query: 'V1.0' }),
      completion: { kind: 'all', conditions: [value(c('filter'), missingQuery), { kind: 'absent', selector: row('v1.0.0') }] },
    }),
    s('empty', lessonText('tagsNavigation', 'emptyTitle'), lessonText('tagsNavigation', 'emptyDescription'), panel + ' .repo-state-text', {
      prepare: seed({ query: missingQuery }),
    }),
    s('clear', lessonText('tagsNavigation', 'clearTitle'), lessonText('tagsNavigation', 'clearDescription'), c('filter'), {
      prepare: seed({ query: missingQuery }),
      completion: { kind: 'all', conditions: [value(c('filter'), ''), element(row('v1.0.0'))] },
    }),
    s('select', lessonText('tagsNavigation', 'selectTitle'), lessonText('tagsNavigation', 'selectDescription'), row('v1.0.0'), {
      prepare: seed(),
      gesture: 'enter',
      completion: element(commitPanel(2)),
    }),
    s('reference', lessonText('tagsNavigation', 'referenceTitle'), lessonText('tagsNavigation', 'referenceDescription'), graphRow(2) + ' .commit-refs', {
      prepare: seed({ selected: 'old' }),
    }),
    s('head', lessonText('tagsNavigation', 'headTitle'), lessonText('tagsNavigation', 'headDescription'), graphRow(4), { prepare: seed({ selected: 'old' }) }),
    s('open-file', lessonText('tagsNavigation', 'openFileTitle'), lessonText('tagsNavigation', 'openFileDescription'), commitPanel(2) + ' ' + commitFile(), {
      prepare: seed({ selected: 'old' }),
      completion: element(historyViewer(2)),
    }),
    s('diff', lessonText('tagsNavigation', 'diffTitle'), lessonText('tagsNavigation', 'diffDescription'), historyViewer(2), {
      prepare: seed({ selected: 'old', file: 'diff' }),
    }),
    s('text', lessonText('tagsNavigation', 'textTitle'), lessonText('tagsNavigation', 'textDescription'), fileTab('text'), {
      prepare: seed({ selected: 'old', file: 'diff' }),
      completion: element(historyViewer(2) + '[data-tab="text"]'),
    }),
    s('contents', lessonText('tagsNavigation', 'contentsTitle'), lessonText('tagsNavigation', 'contentsDescription'), historyViewer(2), {
      prepare: seed({ selected: 'old', file: 'text' }),
    }),
    s('close-file', lessonText('tagsNavigation', 'closeFileTitle'), lessonText('tagsNavigation', 'closeFileDescription'), fileControl('close-file'), {
      prepare: seed({ selected: 'old', file: 'text' }),
      completion: { kind: 'absent', selector: historyViewer(2) },
    }),
    s('current', lessonText('tagsNavigation', 'currentTitle'), lessonText('tagsNavigation', 'currentDescription'), graphRow(4), {
      prepare: seed(),
      completion: element(commitPanel(4)),
    }),
    s('publishing', lessonText('tagsNavigation', 'publishingTitle'), lessonText('tagsNavigation', 'publishingDescription'), c('push'), { prepare: seed() }),
    s('finish', lessonText('tagsNavigation', 'finishTitle'), lessonText('tagsNavigation', 'finishDescription'), panel, { prepare: seed() }),
  ],
};
