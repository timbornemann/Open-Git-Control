import { lessonText } from './messages';
import type { TutorialStep, TutorialText } from './types';
import {
  resetStep as s,
  resetRecipe as recipe,
  resetMenu,
  resetDialog,
  resetConfirm,
  resetCancel,
  resetGuardDialog,
  type ResetMode,
} from './resetLessonHelpers';
import { mergeHead, mergeContext, element } from './mergeLessonHelpers';
import { graphRow } from './historyLessonHelpers';
const effects: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetReviewSteps', 'soft'),
  mixed: lessonText('resetReviewSteps', 'mixed'),
  hard: lessonText('resetReviewSteps', 'hard'),
};
export const resetReviewSteps = (mode: ResetMode): TutorialStep[] => [
  s('menu', lessonText('resetReviewSteps', 'menuTitle'), lessonText('resetReviewSteps', 'menuDescription'), graphRow(3), {
    prepare: recipe(mode, 'source'),
    gesture: 'contextmenu',
    completion: element(resetMenu(mode)),
  }),
  s('mode', lessonText('resetReviewSteps', 'modeTitle', { mode }), effects[mode], resetMenu(mode), { prepare: recipe(mode, 'menu') }),
  s('open', lessonText('resetReviewSteps', 'openTitle'), lessonText('resetReviewSteps', 'openDescription'), resetMenu(mode), {
    prepare: recipe(mode, 'menu'),
    completion: element(resetDialog),
  }),
  s('message', lessonText('resetReviewSteps', 'messageTitle'), effects[mode], resetDialog + ' .dialog-message', {
    prepare: recipe(mode, 'dialog'),
  }),
  s('target-context', lessonText('resetReviewSteps', 'targetContextTitle'), lessonText('resetReviewSteps', 'targetContextDescription'), mergeContext(1), {
    prepare: recipe(mode, 'dialog'),
  }),
  s('mode-context', lessonText('resetReviewSteps', 'modeContextTitle'), lessonText('resetReviewSteps', 'modeContextDescription', { mode }), mergeContext(2), {
    prepare: recipe(mode, 'dialog'),
  }),
  s('impact', lessonText('resetReviewSteps', 'impactTitle'), effects[mode], resetDialog + ' .dialog-impact', {
    prepare: recipe(mode, 'dialog'),
  }),
  s('cancel', lessonText('resetReviewSteps', 'cancelTitle'), lessonText('resetReviewSteps', 'cancelDescription'), resetCancel, {
    prepare: recipe(mode, 'dialog'),
    completion: { kind: 'absent', selector: resetDialog },
  }),
  s('kept', lessonText('resetReviewSteps', 'keptTitle'), lessonText('resetReviewSteps', 'keptDescription'), mergeHead(4), {
    prepare: recipe(mode, 'cancelled'),
  }),
  s('menu-again', lessonText('resetReviewSteps', 'menuAgainTitle'), lessonText('resetReviewSteps', 'menuAgainDescription'), graphRow(3), {
    prepare: recipe(mode, 'cancelled'),
    gesture: 'contextmenu',
    completion: element(resetMenu(mode)),
  }),
  s('open-again', lessonText('resetReviewSteps', 'openAgainTitle'), lessonText('resetReviewSteps', 'openAgainDescription', { mode }), resetMenu(mode), {
    prepare: recipe(mode, 'menu'),
    completion: element(resetDialog),
  }),
  s('confirm', lessonText('resetReviewSteps', 'confirmTitle'), lessonText('resetReviewSteps', 'confirmDescription'), resetConfirm, {
    prepare: recipe(mode, 'dialog'),
    completion: element(resetGuardDialog(mode)),
  }),
];
