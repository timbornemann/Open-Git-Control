import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { resetStep as s, resetRecipe as recipe, type ResetMode } from './resetLessonHelpers';
import { stagingRow } from './stagingLessonHelpers';
import { graphRow, commitPanel, historyViewer, fileTab } from './historyLessonHelpers';
import { fileControl } from './fileLessonHelpers';
import { element } from './mergeLessonHelpers';
const closed = { kind: 'absent' as const, selector: '.file-viewer' };
export const resetStartingSteps = (mode: ResetMode): TutorialStep[] => [
  s('planes', lessonText('resetStartingSteps', 'planesTitle'), lessonText('resetStartingSteps', 'planesDescription'), '[data-tutorial="staging"]', {
    prepare: recipe(mode),
  }),
  s(
    'open-index',
    lessonText('resetStartingSteps', 'openIndexTitle'),
    lessonText('resetStartingSteps', 'openIndexDescription'),
    stagingRow('staged', 'README.md'),
    { prepare: recipe(mode), completion: element(historyViewer('staged')) },
  ),
  s('index-tab', lessonText('resetStartingSteps', 'indexTabTitle'), lessonText('resetStartingSteps', 'indexTabDescription'), fileTab('diff'), {
    prepare: recipe(mode, 'before-staged'),
    completion: element(historyViewer('staged') + '[data-tab="diff"]'),
  }),
  s('index-before', lessonText('resetStartingSteps', 'indexBeforeTitle'), lessonText('resetStartingSteps', 'indexBeforeDescription'), '.file-viewer-diff', {
    prepare: recipe(mode, 'before-staged'),
  }),
  s('close-index', lessonText('resetStartingSteps', 'closeIndexTitle'), lessonText('resetStartingSteps', 'closeIndexDescription'), fileControl('close-file'), {
    prepare: recipe(mode, 'before-staged'),
    completion: closed,
  }),
  s(
    'open-work',
    lessonText('resetStartingSteps', 'openWorkTitle'),
    lessonText('resetStartingSteps', 'openWorkDescription'),
    stagingRow('unstaged', 'README.md'),
    { prepare: recipe(mode), completion: element(historyViewer()) },
  ),
  s('work-tab', lessonText('resetStartingSteps', 'workTabTitle'), lessonText('resetStartingSteps', 'workTabDescription'), fileTab('diff'), {
    prepare: recipe(mode, 'before-work'),
    completion: element(historyViewer() + '[data-tab="diff"]'),
  }),
  s('work-before', lessonText('resetStartingSteps', 'workBeforeTitle'), lessonText('resetStartingSteps', 'workBeforeDescription'), '.file-viewer-diff', {
    prepare: recipe(mode, 'before-work'),
  }),
  s('close-work', lessonText('resetStartingSteps', 'closeWorkTitle'), lessonText('resetStartingSteps', 'closeWorkDescription'), fileControl('close-file'), {
    prepare: recipe(mode, 'before-work'),
    completion: closed,
  }),
  s('select', lessonText('resetStartingSteps', 'selectTitle'), lessonText('resetStartingSteps', 'selectDescription'), graphRow(3), {
    prepare: recipe(mode),
    completion: element(commitPanel(3)),
  }),
  s('target', lessonText('resetStartingSteps', 'targetTitle'), lessonText('resetStartingSteps', 'targetDescription'), graphRow(3), {
    prepare: recipe(mode, 'source'),
  }),
];
