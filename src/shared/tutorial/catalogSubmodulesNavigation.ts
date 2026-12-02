import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  submoduleStep as s,
  submoduleRecipe as seed,
  submodulePanel as panel,
  submoduleToggle as toggle,
  submoduleRow as row,
  submoduleField as field,
  submoduleControl as c,
  submoduleConfigViewer as viewer,
} from './submoduleLessonHelpers';
import { branchControl, branchElement as element } from './branchLessonHelpers';
import { fileRow } from './fileLessonHelpers';
export const TUTORIAL_SUBMODULES_NAVIGATION: TutorialChapter = {
  id: 'submodules-navigation',
  section: 'repo',
  title: lessonText('submodulesNavigation', 'submodulesNavigationTitle'),
  description: lessonText('submodulesNavigation', 'submodulesNavigationDescription'),
  question: lessonText('submodulesNavigation', 'submodulesNavigationQuestion'),
  keywords: tutorialKeywords(lessonText('submodulesNavigation', 'submodulesNavigationKeywords')),
  steps: [
    s(
      'overview',
      lessonText('submodulesNavigation', 'overviewTitle'),
      lessonText('submodulesNavigation', 'overviewDescription'),
      branchControl('sidebar-toggle'),
      { continue: false, prepare: seed({ sidebarCollapsed: true, collapsed: true }) },
    ),
    s(
      'sidebar',
      lessonText('submodulesNavigation', 'sidebarTitle'),
      lessonText('submodulesNavigation', 'sidebarDescription'),
      branchControl('sidebar-toggle'),
      { prepare: seed({ sidebarCollapsed: true, collapsed: true }), completion: element(panel) },
    ),
    s('expand', lessonText('submodulesNavigation', 'expandTitle'), lessonText('submodulesNavigation', 'expandDescription'), toggle, {
      prepare: seed({ collapsed: true }),
      completion: element(toggle + '[aria-expanded="true"]'),
    }),
    s('path', lessonText('submodulesNavigation', 'pathTitle'), lessonText('submodulesNavigation', 'pathDescription'), row, { prepare: seed() }),
    s('commit', lessonText('submodulesNavigation', 'commitTitle'), lessonText('submodulesNavigation', 'commitDescription'), field('commit'), {
      prepare: seed(),
    }),
    s('state', lessonText('submodulesNavigation', 'stateTitle'), lessonText('submodulesNavigation', 'stateDescription'), field('state'), { prepare: seed() }),
    s('summary', lessonText('submodulesNavigation', 'summaryTitle'), lessonText('submodulesNavigation', 'summaryDescription'), field('state'), {
      prepare: seed(),
    }),
    s('collapse', lessonText('submodulesNavigation', 'collapseTitle'), lessonText('submodulesNavigation', 'collapseDescription'), toggle, {
      prepare: seed(),
      completion: element(toggle + '[aria-expanded="false"]'),
    }),
    s('reopen', lessonText('submodulesNavigation', 'reopenTitle'), lessonText('submodulesNavigation', 'reopenDescription'), toggle, {
      prepare: seed({ collapsed: true }),
      completion: element(toggle + '[aria-expanded="true"]'),
    }),
    s('files', lessonText('submodulesNavigation', 'filesTitle'), lessonText('submodulesNavigation', 'filesDescription'), branchControl('open-files'), {
      prepare: seed(),
      completion: element(branchControl('open-files') + '[aria-pressed="true"]'),
    }),
    s(
      'configuration',
      lessonText('submodulesNavigation', 'configurationTitle'),
      lessonText('submodulesNavigation', 'configurationDescription'),
      fileRow('.gitmodules'),
      { prepare: seed({ files: true }), completion: element(viewer) },
    ),
    s(
      'mapping',
      lessonText('submodulesNavigation', 'mappingTitle'),
      lessonText('submodulesNavigation', 'mappingDescription'),
      viewer + ' [data-tutorial="file-editor"]',
      { prepare: seed({ config: true }) },
    ),
    s(
      'close-file',
      lessonText('submodulesNavigation', 'closeFileTitle'),
      lessonText('submodulesNavigation', 'closeFileDescription'),
      branchControl('close-file'),
      { prepare: seed({ config: true }), completion: { kind: 'absent', selector: viewer } },
    ),
    s('open-purpose', lessonText('submodulesNavigation', 'openPurposeTitle'), lessonText('submodulesNavigation', 'openPurposeDescription'), c('open'), {
      prepare: seed(),
    }),
    s('open', lessonText('submodulesNavigation', 'openTitle'), lessonText('submodulesNavigation', 'openDescription'), c('open'), {
      prepare: seed(),
      gesture: 'enter',
      action: 'submodule-opened',
    }),
    s('opened', lessonText('submodulesNavigation', 'openedTitle'), lessonText('submodulesNavigation', 'openedDescription'), panel, {
      prepare: seed({ opened: true }),
    }),
  ],
};
