import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { resetStep as s, resetRecipe, type ResetMode } from './resetLessonHelpers';
import { resetStartingSteps } from './resetStartingSteps';
import { resetReviewSteps } from './resetReviewSteps';
import { resetSafetySteps } from './resetSafetySteps';
import { resetResultSteps } from './resetResultSteps';
const titles: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetModes', 'soft'),
  mixed: lessonText('resetModes', 'mixed'),
  hard: lessonText('resetModes', 'hard'),
};
const descriptions: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetModes', 'softInspectThreeFileVersionsTheTargetAnd'),
  mixed: lessonText('resetModes', 'mixedCompareIndexAndWorkingFileDeliberatelyReset'),
  hard: lessonText('resetModes', 'hardReadTheStagedAndLaterDraftsReview'),
};
const questions: Record<ResetMode, TutorialText> = {
  soft: lessonText('resetModes', 'softHowDoImoveBackAcommit'),
  mixed: lessonText('resetModes', 'mixedHowDoIresetTheIndexWithout'),
  hard: lessonText('resetModes', 'hardHowDoIdeliberatelyDiscardTrackedChanges'),
};
function buildResetLesson(mode: ResetMode): TutorialChapter {
  return {
    id: 'reset-' + mode,
    section: 'repo',
    title: titles[mode],
    description: descriptions[mode],
    question: questions[mode],
    keywords: tutorialKeywords(lessonText('resetModes', 'resetModeKeywords', { mode })),
    steps: [
      s('scope', titles[mode], descriptions[mode], '[data-tutorial="graph"]', { prepare: resetRecipe(mode) }),
      ...resetStartingSteps(mode),
      ...resetReviewSteps(mode),
      ...resetSafetySteps(mode),
      ...resetResultSteps(mode),
    ],
  };
}
export const TUTORIAL_RESET_SOFT = buildResetLesson('soft');
export const TUTORIAL_RESET_MIXED = buildResetLesson('mixed');
export const TUTORIAL_RESET_HARD = buildResetLesson('hard');
