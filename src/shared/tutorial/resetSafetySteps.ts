import { lessonText } from './messages';
import type { TutorialStep } from './types';
import {
  resetStep as s,
  resetRecipe as recipe,
  resetMenu,
  resetDialog,
  resetConfirm,
  resetGuardDialog as dialog,
  resetGuardConfirm as confirm,
  resetGuardCancel as cancel,
  resetResult,
  type ResetMode,
} from './resetLessonHelpers';
import { graphRow, historyContent } from './historyLessonHelpers';
import { mergeHead, element } from './mergeLessonHelpers';
export const resetSafetySteps = (mode: ResetMode): TutorialStep[] => [
  s(
    'guard-message',
    lessonText('resetSafetySteps', 'guardMessageTitle'),
    lessonText('resetSafetySteps', 'guardMessageDescription'),
    dialog(mode) + ' .dialog-message',
    { prepare: recipe(mode, 'guard') },
  ),
  s(
    'guard-command',
    lessonText('resetSafetySteps', 'guardCommandTitle'),
    lessonText('resetSafetySteps', 'guardCommandDescription', { mode }),
    dialog(mode) + ' .dialog-context-list dd:nth-of-type(1)',
    { prepare: recipe(mode, 'guard') },
  ),
  s(
    'guard-hint',
    lessonText('resetSafetySteps', 'guardHintTitle'),
    lessonText('resetSafetySteps', 'guardHintDescription'),
    dialog(mode) + ' .dialog-context-list dd:nth-of-type(2)',
    { prepare: recipe(mode, 'guard') },
  ),
  s(
    'guard-impact',
    lessonText('resetSafetySteps', 'guardImpactTitle'),
    mode === 'hard'
      ? lessonText('resetSafetySteps', 'guardImpactDescription')
      : mode === 'mixed'
        ? lessonText('resetSafetySteps', 'guardImpactDescriptionMixedStillResetsTheIndexToThe')
        : lessonText('resetSafetySteps', 'guardImpactDescriptionSoftStillMovesOnlyHeadAndMain'),
    dialog(mode) + ' .dialog-impact',
    { prepare: recipe(mode, 'guard') },
  ),
  s('guard-cancel', lessonText('resetSafetySteps', 'guardCancelTitle'), lessonText('resetSafetySteps', 'guardCancelDescription'), cancel(mode), {
    prepare: recipe(mode, 'guard'),
    completion: {
      kind: 'all',
      conditions: [
        { kind: 'absent', selector: resetDialog },
        element(mergeHead(4)),
        {
          kind: 'working-tree',
          staged: ['README.md'],
          unstaged: ['README.md'],
          untracked: ['notes.txt'],
          content: [
            { path: 'README.md', source: 'index', value: historyContent('index') },
            { path: 'README.md', source: 'worktree', value: historyContent('work') },
          ],
        },
      ],
    },
  }),
  s('guard-kept', lessonText('resetSafetySteps', 'guardKeptTitle'), lessonText('resetSafetySteps', 'guardKeptDescription'), mergeHead(4), {
    prepare: recipe(mode, 'guard-cancelled'),
  }),
  s('guard-menu', lessonText('resetSafetySteps', 'guardMenuTitle'), lessonText('resetSafetySteps', 'guardMenuDescription'), graphRow(3), {
    prepare: recipe(mode, 'guard-cancelled'),
    gesture: 'contextmenu',
    completion: element(resetMenu(mode)),
  }),
  s(
    'guard-reset-open',
    lessonText('resetSafetySteps', 'guardResetOpenTitle'),
    lessonText('resetSafetySteps', 'guardResetOpenDescription', { mode }),
    resetMenu(mode),
    { prepare: recipe(mode, 'menu'), completion: element(resetDialog) },
  ),
  s('guard-reopen', lessonText('resetSafetySteps', 'guardReopenTitle'), lessonText('resetSafetySteps', 'guardReopenDescription'), resetConfirm, {
    prepare: recipe(mode, 'dialog'),
    completion: element(dialog(mode)),
  }),
  s('guard-confirm', lessonText('resetSafetySteps', 'guardConfirmTitle'), lessonText('resetSafetySteps', 'guardConfirmDescription'), confirm(mode), {
    prepare: recipe(mode, 'guard'),
    completion: resetResult(mode),
  }),
];
