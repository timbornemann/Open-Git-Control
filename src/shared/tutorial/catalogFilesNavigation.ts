import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { fileStep as s, fileControl as c, fileRow as row, fileTab as tab, fileRecipe as seed, fileViewer, editor, element } from './fileLessonHelpers';
const code = { click: [row('src'), row('src/app.ts')] };

export const TUTORIAL_FILES_NAVIGATION: TutorialChapter = {
  id: 'files-navigation',
  section: 'repo',
  title: lessonText('filesNavigation', 'filesNavigationTitle'),
  description: lessonText('filesNavigation', 'filesNavigationDescription'),
  question: lessonText('filesNavigation', 'filesNavigationQuestion'),
  keywords: tutorialKeywords(lessonText('filesNavigation', 'filesNavigationKeywords')),
  steps: [
    s('overview', lessonText('filesNavigation', 'overviewTitle'), lessonText('filesNavigation', 'overviewDescription'), c('open-files'), {
      continue: false,
      openView: undefined,
    }),
    s('open-tree', lessonText('filesNavigation', 'openTreeTitle'), lessonText('filesNavigation', 'openTreeDescription'), c('open-files'), {
      openView: undefined,
      completion: element(`${c('open-files')}[aria-pressed="true"]`),
    }),
    s('tree', lessonText('filesNavigation', 'treeTitle'), lessonText('filesNavigation', 'treeDescription'), row('src')),
    s('expand', lessonText('filesNavigation', 'expandTitle'), lessonText('filesNavigation', 'expandDescription'), row('src'), {
      completion: element(row('src/app.ts')),
    }),
    s('open-code', lessonText('filesNavigation', 'openCodeTitle'), lessonText('filesNavigation', 'openCodeDescription'), row('src/app.ts'), {
      prepare: { click: [row('src')] },
      completion: element('.file-viewer[data-path="src/app.ts"][data-tab="text"]'),
    }),
    s('source', lessonText('filesNavigation', 'sourceTitle'), lessonText('filesNavigation', 'sourceDescription'), c('file-source'), { prepare: code }),
    s('tabs', lessonText('filesNavigation', 'tabsTitle'), lessonText('filesNavigation', 'tabsDescription'), '.file-viewer-tabs', { prepare: code }),
    s('close-code', lessonText('filesNavigation', 'closeCodeTitle'), lessonText('filesNavigation', 'closeCodeDescription'), c('close-file'), {
      prepare: code,
      completion: { kind: 'absent', selector: '.file-viewer' },
    }),
    s('collapse', lessonText('filesNavigation', 'collapseTitle'), lessonText('filesNavigation', 'collapseDescription'), row('src'), {
      prepare: { click: [row('src')] },
      completion: element(`${row('src')}[aria-expanded="false"]`),
    }),
    s('open-readme', lessonText('filesNavigation', 'openReadmeTitle'), lessonText('filesNavigation', 'openReadmeDescription'), row(), {
      completion: element(`${fileViewer}[data-tab="text"]`),
    }),
    s('text', lessonText('filesNavigation', 'textTitle'), lessonText('filesNavigation', 'textDescription'), editor, { prepare: seed() }),
    s('open-diff', lessonText('filesNavigation', 'openDiffTitle'), lessonText('filesNavigation', 'openDiffDescription'), tab('diff'), {
      prepare: seed(),
      completion: element(`${fileViewer}[data-tab="diff"] .diff-empty-state`),
    }),
    s('return-text', lessonText('filesNavigation', 'returnTextTitle'), lessonText('filesNavigation', 'returnTextDescription'), tab('text'), {
      prepare: seed('head', 'head', { click: [row(), tab('diff')] }),
      completion: element(`${fileViewer}[data-tab="text"] ${editor}`),
    }),
    s('close-readme', lessonText('filesNavigation', 'closeReadmeTitle'), lessonText('filesNavigation', 'closeReadmeDescription'), c('close-file'), {
      prepare: seed(),
      completion: { kind: 'absent', selector: fileViewer },
    }),
    s('return-staging', lessonText('filesNavigation', 'returnStagingTitle'), lessonText('filesNavigation', 'returnStagingDescription'), c('open-staging'), {
      completion: element(`${c('open-staging')}[aria-pressed="true"]`),
    }),
    s('finish', lessonText('filesNavigation', 'finishTitle'), lessonText('filesNavigation', 'finishDescription'), c('staging'), {
      openView: undefined,
      inspector: 'staging',
    }),
  ].flatMap(withTextViewSteps({ 'open-readme': 'README.md' })),
};
