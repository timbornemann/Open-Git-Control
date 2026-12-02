import { lessonText } from './messages';
import type { TutorialStep } from './types';
import { rebaseStep as s, rebaseField, rebaseConfirm, rebaseContext } from './rebaseLessonHelpers';
import { rebaseStartingSteps } from './rebaseStartingSteps';
import { rebasePauseRecipe as recipe, rebaseControl, rebaseTodoValue, rebasePauseFailure, rebasePauseDismiss } from './rebasePauseLessonHelpers';
import { rebasePauseTodo, isConflictRebaseLesson, type RebasePauseKind, rebaseOriginalMain } from './rebasePauseExamples';
import { mergeHead, element } from './mergeLessonHelpers';
import { fileControl as c } from './fileLessonHelpers';
export function rebasePauseStartingSteps(kind: RebasePauseKind): TutorialStep[] {
  const conflict = isConflictRebaseLesson(kind);
  return [
    ...rebaseStartingSteps(conflict ? 'review' : 'reorder'),
    s(
      'pause-base',
      lessonText('rebasePauseStartingSteps', 'pauseBaseTitle'),
      lessonText('rebasePauseStartingSteps', 'pauseBaseDescription'),
      rebaseContext(1),
      { prepare: recipe(kind, 'dialog') },
    ),
    s(
      'pause-count',
      lessonText('rebasePauseStartingSteps', 'pauseCountTitle'),
      lessonText('rebasePauseStartingSteps', 'pauseCountDescription'),
      rebaseContext(2),
      { prepare: recipe(kind, 'dialog') },
    ),
    s(
      'pause-todo',
      conflict
        ? lessonText('rebasePauseStartingSteps', 'pauseTodoTitle')
        : lessonText('rebasePauseStartingSteps', 'pauseTodoTitlePauseAtTheOlderCommitWithEdit'),
      conflict
        ? lessonText('rebasePauseStartingSteps', 'pauseTodoDescriptionVariantConflict')
        : lessonText('rebasePauseStartingSteps', 'pauseTodoDescriptionVariantOther'),
      rebaseField,
      { prepare: recipe(kind, 'dialog'), completion: rebaseTodoValue(rebasePauseTodo(kind)) },
    ),
    s(
      'pause-start',
      lessonText('rebasePauseStartingSteps', 'pauseStartTitle'),
      conflict
        ? lessonText('rebasePauseStartingSteps', 'pauseStartDescriptionVariantConflict')
        : lessonText('rebasePauseStartingSteps', 'pauseStartDescriptionVariantOther'),
      rebaseConfirm,
      { prepare: recipe(kind, 'todo'), action: conflict ? 'rebase-conflict' : 'rebase-paused', completion: element(mergeHead(conflict ? 2 : 3)) },
    ),
    s(
      'pause-head',
      lessonText('rebasePauseStartingSteps', 'pauseHeadTitle'),
      conflict
        ? lessonText('rebasePauseStartingSteps', 'pauseHeadDescriptionVariantConflict')
        : lessonText('rebasePauseStartingSteps', 'pauseHeadDescriptionVariantOther'),
      mergeHead(conflict ? 2 : 3),
      { prepare: recipe(kind, 'paused') },
    ),
    s(
      'pause-main',
      lessonText('rebasePauseStartingSteps', 'pauseMainTitle'),
      lessonText('rebasePauseStartingSteps', 'pauseMainDescription'),
      rebaseOriginalMain,
      { prepare: recipe(kind, 'paused') },
    ),
    ...(conflict
      ? [
          s(
            'pause-notice',
            lessonText('rebasePauseStartingSteps', 'pauseNoticeTitle'),
            lessonText('rebasePauseStartingSteps', 'pauseNoticeDescription'),
            rebasePauseFailure + ' .toast-msg',
            { prepare: recipe(kind, 'paused') },
          ),
          s(
            'pause-dismiss',
            lessonText('rebasePauseStartingSteps', 'pauseDismissTitle'),
            lessonText('rebasePauseStartingSteps', 'pauseDismissDescription'),
            rebasePauseDismiss,
            { prepare: recipe(kind, 'paused'), completion: { kind: 'absent' as const, selector: rebasePauseFailure } },
          ),
        ]
      : []),
    s(
      'pause-inspector',
      lessonText('rebasePauseStartingSteps', 'pauseInspectorTitle'),
      lessonText('rebasePauseStartingSteps', 'pauseInspectorDescription'),
      c('close-inspector'),
      { prepare: recipe(kind, conflict ? 'notice-dismissed' : 'paused'), completion: element(c('open-staging')) },
    ),
    s(
      'pause-staging',
      lessonText('rebasePauseStartingSteps', 'pauseStagingTitle'),
      lessonText('rebasePauseStartingSteps', 'pauseStagingDescription'),
      c('open-staging'),
      {
        prepare: recipe(kind, 'staging'),
        completion: { kind: 'all', conditions: [element(c('open-staging') + '[aria-pressed="true"]'), element(rebaseControl('actions'))] },
      },
    ),
    s(
      'pause-operation',
      lessonText('rebasePauseStartingSteps', 'pauseOperationTitle'),
      conflict
        ? lessonText('rebasePauseStartingSteps', 'pauseOperationDescriptionVariantConflict')
        : lessonText('rebasePauseStartingSteps', 'pauseOperationDescriptionVariantOther'),
      rebaseControl('actions'),
      { prepare: recipe(kind, 'staging') },
    ),
  ];
}
