import { lessonText } from './messages';
import type { TutorialStep } from './types';
import type { RebaseLessonMode } from './rebaseLessonExamples';
import { rebaseStep as s, rebaseRecipe as recipe, rebaseMenu } from './rebaseLessonHelpers';
import { commitInspectorClosed, graphRow, commitPanel, commitFile, historyViewer } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl } from './fileLessonHelpers';
export function rebaseStartingSteps(mode: RebaseLessonMode): TutorialStep[] {
  const path = mode === 'reorder' ? 'LICENSE' : 'README.md';
  return [
    s('head', lessonText('rebaseStartingSteps', 'headTitle'), lessonText('rebaseStartingSteps', 'headDescription'), mergeHead(4), { prepare: recipe(mode) }),
    s(
      'publication',
      lessonText('rebaseStartingSteps', 'publicationTitle'),
      lessonText('rebaseStartingSteps', 'publicationDescription'),
      graphRow(2) + ' .commit-refs',
      { prepare: recipe(mode) },
    ),
    s('select', lessonText('rebaseStartingSteps', 'selectTitle'), lessonText('rebaseStartingSteps', 'selectDescription'), graphRow(3), {
      prepare: recipe(mode),
      completion: element(commitPanel(3)),
    }),
    s(
      'original-message',
      lessonText('rebaseStartingSteps', 'originalMessageTitle'),
      lessonText('rebaseStartingSteps', 'originalMessageDescription'),
      '.commit-details-description',
      { prepare: recipe(mode, 'selected') },
    ),
    s(
      'source-file',
      lessonText('rebaseStartingSteps', 'sourceFileTitle'),
      mode === 'reorder'
        ? lessonText('rebaseStartingSteps', 'sourceFileDescriptionVariantModeReorder')
        : lessonText('rebaseStartingSteps', 'sourceFileDescriptionVariantOther'),
      commitPanel(3) + ' ' + commitFile(path),
      { prepare: recipe(mode, 'selected'), completion: element(historyViewer(3, path)) },
    ),
    s('source-diff', lessonText('rebaseStartingSteps', 'sourceDiffTitle'), lessonText('rebaseStartingSteps', 'sourceDiffDescription'), historyViewer(3, path), {
      prepare: recipe(mode, 'source-diff'),
    }),
    s(
      'close-source',
      lessonText('rebaseStartingSteps', 'closeSourceTitle'),
      lessonText('rebaseStartingSteps', 'closeSourceDescription'),
      fileControl('close-inspector'),
      { prepare: recipe(mode, 'source-diff'), completion: commitInspectorClosed },
    ),
    s('select-again', lessonText('rebaseStartingSteps', 'selectAgainTitle'), lessonText('rebaseStartingSteps', 'selectAgainDescription'), graphRow(3), {
      prepare: recipe(mode),
      completion: element(commitPanel(3)),
    }),
    s('menu', lessonText('rebaseStartingSteps', 'menuTitle'), lessonText('rebaseStartingSteps', 'menuDescription'), graphRow(3), {
      prepare: recipe(mode, 'selected'),
      gesture: 'contextmenu',
      completion: element(rebaseMenu),
    }),
    s('open', lessonText('rebaseStartingSteps', 'openTitle'), lessonText('rebaseStartingSteps', 'openDescription'), rebaseMenu, {
      prepare: recipe(mode, 'menu'),
      completion: element('[data-dialog-field="todo"] textarea'),
    }),
  ];
}
