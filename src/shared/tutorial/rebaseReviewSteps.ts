import { lessonText } from './messages';
import type { TutorialStep, TutorialText } from './types';
import {
  rebaseStep as s,
  rebaseRecipe as recipe,
  rebaseField,
  rebaseDialog,
  rebaseContext,
  rebaseCancel,
  rebaseMenu,
  rebaseConfirm,
} from './rebaseLessonHelpers';
import { rebaseTodo, rebaseResultNumber, type RebaseLessonMode } from './rebaseLessonExamples';
import { graphRow } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
const instructions: Record<RebaseLessonMode, TutorialText> = {
  review: lessonText('rebaseReviewSteps', 'review'),
  reword: lessonText('rebaseReviewSteps', 'reword'),
  squash: lessonText('rebaseReviewSteps', 'squash'),
  fixup: lessonText('rebaseReviewSteps', 'fixup'),
  drop: lessonText('rebaseReviewSteps', 'drop'),
  reorder: lessonText('rebaseReviewSteps', 'reorder'),
};
export function rebaseReviewSteps(mode: RebaseLessonMode): TutorialStep[] {
  return [
    s('base', lessonText('rebaseReviewSteps', 'baseTitle'), lessonText('rebaseReviewSteps', 'baseDescription'), rebaseContext(1), {
      prepare: recipe(mode, 'dialog'),
    }),
    s('count', lessonText('rebaseReviewSteps', 'countTitle'), lessonText('rebaseReviewSteps', 'countDescription'), rebaseContext(2), {
      prepare: recipe(mode, 'dialog'),
    }),
    s('order', lessonText('rebaseReviewSteps', 'orderTitle'), lessonText('rebaseReviewSteps', 'orderDescription'), rebaseField, {
      prepare: recipe(mode, 'dialog'),
    }),
    s('action-column', lessonText('rebaseReviewSteps', 'actionColumnTitle'), lessonText('rebaseReviewSteps', 'actionColumnDescription'), rebaseField, {
      prepare: recipe(mode, 'dialog'),
    }),
    s('hash-column', lessonText('rebaseReviewSteps', 'hashColumnTitle'), lessonText('rebaseReviewSteps', 'hashColumnDescription'), rebaseField, {
      prepare: recipe(mode, 'dialog'),
    }),
    s('subject-column', lessonText('rebaseReviewSteps', 'subjectColumnTitle'), lessonText('rebaseReviewSteps', 'subjectColumnDescription'), rebaseField, {
      prepare: recipe(mode, 'dialog'),
    }),
    s('required', lessonText('rebaseReviewSteps', 'requiredTitle'), lessonText('rebaseReviewSteps', 'requiredDescription'), rebaseField, {
      prepare: recipe(mode, 'dialog'),
    }),
    s(
      'edit-todo',
      mode === 'review' ? lessonText('rebaseReviewSteps', 'editTodoTitle') : lessonText('rebaseReviewSteps', 'editTodoTitleMakeTheIntendedTodoEdit'),
      instructions[mode],
      rebaseField,
      {
        prepare: recipe(mode, 'dialog'),
        ...(mode === 'review' ? {} : { completion: { kind: 'value' as const, selector: rebaseField, value: rebaseTodo(mode) } }),
      },
    ),
    s('impact', lessonText('rebaseReviewSteps', 'impactTitle'), lessonText('rebaseReviewSteps', 'impactDescription'), rebaseDialog + ' .dialog-impact', {
      prepare: recipe(mode, 'edited'),
    }),
    s('cancel', lessonText('rebaseReviewSteps', 'cancelTitle'), lessonText('rebaseReviewSteps', 'cancelDescription'), rebaseCancel, {
      prepare: recipe(mode, 'edited'),
      completion: { kind: 'absent', selector: rebaseField },
    }),
    s('cancel-check', lessonText('rebaseReviewSteps', 'cancelCheckTitle'), lessonText('rebaseReviewSteps', 'cancelCheckDescription'), mergeHead(4), {
      prepare: recipe(mode, 'cancelled'),
    }),
    s('reopen-menu', lessonText('rebaseReviewSteps', 'reopenMenuTitle'), lessonText('rebaseReviewSteps', 'reopenMenuDescription'), graphRow(3), {
      prepare: recipe(mode, 'cancelled'),
      gesture: 'contextmenu',
      completion: element(rebaseMenu),
    }),
    s('reopen', lessonText('rebaseReviewSteps', 'reopenTitle'), lessonText('rebaseReviewSteps', 'reopenDescription'), rebaseMenu, {
      prepare: recipe(mode, 'menu'),
      completion: element(rebaseField),
    }),
    s(
      'restore-todo',
      mode === 'review' ? lessonText('rebaseReviewSteps', 'restoreTodoTitle') : lessonText('rebaseReviewSteps', 'restoreTodoTitleEnterTheIntendedEditAgain'),
      instructions[mode],
      rebaseField,
      {
        prepare: recipe(mode, 'dialog'),
        ...(mode === 'review' ? {} : { completion: { kind: 'value' as const, selector: rebaseField, value: rebaseTodo(mode) } }),
      },
    ),
    s('apply-review', lessonText('rebaseReviewSteps', 'applyReviewTitle'), lessonText('rebaseReviewSteps', 'applyReviewDescription'), rebaseField, {
      prepare: recipe(mode, 'edited'),
    }),
    s('apply', lessonText('rebaseReviewSteps', 'applyTitle'), lessonText('rebaseReviewSteps', 'applyDescription'), rebaseConfirm, {
      prepare: recipe(mode, 'edited'),
      action: 'rebased',
      completion: element(mergeHead(rebaseResultNumber(mode))),
    }),
  ];
}
