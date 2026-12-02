import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  submoduleStep as s,
  submoduleRecipe as seed,
  submodulePanel as panel,
  submoduleField as field,
  submoduleControl as c,
  submoduleConfigViewer as viewer,
} from './submoduleLessonHelpers';
import { branchControl, branchElement as element } from './branchLessonHelpers';
import { fileRow } from './fileLessonHelpers';
export const TUTORIAL_SUBMODULES_SYNC: TutorialChapter = {
  id: 'submodules-sync',
  section: 'repo',
  title: lessonText('submodulesSync', 'submodulesSyncTitle'),
  description: lessonText('submodulesSync', 'submodulesSyncDescription'),
  question: lessonText('submodulesSync', 'submodulesSyncQuestion'),
  keywords: tutorialKeywords(lessonText('submodulesSync', 'submodulesSyncKeywords')),
  steps: [
    s('overview', lessonText('submodulesSync', 'overviewTitle'), lessonText('submodulesSync', 'overviewDescription'), branchControl('sidebar-toggle'), {
      continue: false,
      prepare: seed({ state: 'changed-url', sidebarCollapsed: true }),
    }),
    s('sidebar', lessonText('submodulesSync', 'sidebarTitle'), lessonText('submodulesSync', 'sidebarDescription'), branchControl('sidebar-toggle'), {
      prepare: seed({ state: 'changed-url', sidebarCollapsed: true }),
      completion: element(panel),
    }),
    s('status', lessonText('submodulesSync', 'statusTitle'), lessonText('submodulesSync', 'statusDescription'), field('state'), {
      prepare: seed({ state: 'changed-url' }),
    }),
    s('files', lessonText('submodulesSync', 'filesTitle'), lessonText('submodulesSync', 'filesDescription'), branchControl('open-files'), {
      prepare: seed({ state: 'changed-url' }),
      completion: element(branchControl('open-files') + '[aria-pressed="true"]'),
    }),
    s('configuration', lessonText('submodulesSync', 'configurationTitle'), lessonText('submodulesSync', 'configurationDescription'), fileRow('.gitmodules'), {
      prepare: seed({ state: 'changed-url', files: true }),
      completion: element(viewer),
    }),
    s('url', lessonText('submodulesSync', 'urlTitle'), lessonText('submodulesSync', 'urlDescription'), viewer + ' [data-tutorial="file-editor"]', {
      prepare: seed({ state: 'changed-url', config: true }),
    }),
    s('local', lessonText('submodulesSync', 'localTitle'), lessonText('submodulesSync', 'localDescription'), viewer + ' [data-tutorial="file-editor"]', {
      prepare: seed({ state: 'changed-url', config: true }),
    }),
    s('close-file', lessonText('submodulesSync', 'closeFileTitle'), lessonText('submodulesSync', 'closeFileDescription'), branchControl('close-file'), {
      prepare: seed({ state: 'changed-url', config: true }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('scope', lessonText('submodulesSync', 'scopeTitle'), lessonText('submodulesSync', 'scopeDescription'), c('sync'), {
      prepare: seed({ state: 'changed-url' }),
    }),
    s('sync', lessonText('submodulesSync', 'syncTitle'), lessonText('submodulesSync', 'syncDescription'), c('sync'), {
      prepare: seed({ state: 'changed-url' }),
      action: 'submodules-synced',
    }),
    s('result', lessonText('submodulesSync', 'resultTitle'), lessonText('submodulesSync', 'resultDescription'), field('commit'), {
      prepare: seed({ state: 'changed-url', synced: true }),
    }),
    s('update', lessonText('submodulesSync', 'updateTitle'), lessonText('submodulesSync', 'updateDescription'), c('update'), {
      prepare: seed({ state: 'changed-url', synced: true }),
      action: 'submodules-updated',
    }),
    s('done', lessonText('submodulesSync', 'doneTitle'), lessonText('submodulesSync', 'doneDescription'), panel, {
      prepare: seed({ state: 'changed-url', synced: true, updated: true }),
    }),
  ],
};
