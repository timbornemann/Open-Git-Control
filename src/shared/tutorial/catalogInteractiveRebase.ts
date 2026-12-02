import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { rebaseStep as s, rebaseRecipe } from './rebaseLessonHelpers';
import type { RebaseLessonMode } from './rebaseLessonExamples';
import { rebaseStartingSteps } from './rebaseStartingSteps';
import { rebaseReviewSteps } from './rebaseReviewSteps';
import { rebaseResultSteps } from './rebaseResultSteps';
type Copy = { title: TutorialText; description: TutorialText; question: TutorialText };
const copy: Record<RebaseLessonMode, Copy> = {
  review: {
    title: lessonText('interactiveRebase', 'reviewTitle'),
    description: lessonText('interactiveRebase', 'reviewDescription'),
    question: lessonText('interactiveRebase', 'reviewQuestion'),
  },
  reword: {
    title: lessonText('interactiveRebase', 'rewordTitle'),
    description: lessonText('interactiveRebase', 'rewordDescription'),
    question: lessonText('interactiveRebase', 'rewordQuestion'),
  },
  squash: {
    title: lessonText('interactiveRebase', 'squashTitle'),
    description: lessonText('interactiveRebase', 'squashDescription'),
    question: lessonText('interactiveRebase', 'squashQuestion'),
  },
  fixup: {
    title: lessonText('interactiveRebase', 'fixupTitle'),
    description: lessonText('interactiveRebase', 'fixupDescription'),
    question: lessonText('interactiveRebase', 'fixupQuestion'),
  },
  drop: {
    title: lessonText('interactiveRebase', 'dropTitle'),
    description: lessonText('interactiveRebase', 'dropDescription'),
    question: lessonText('interactiveRebase', 'dropQuestion'),
  },
  reorder: {
    title: lessonText('interactiveRebase', 'reorderTitle'),
    description: lessonText('interactiveRebase', 'reorderDescription'),
    question: lessonText('interactiveRebase', 'reorderQuestion'),
  },
};
function build(mode: RebaseLessonMode): TutorialChapter {
  return {
    id: 'rebase-' + mode,
    section: 'repo',
    ...copy[mode],
    keywords: tutorialKeywords(lessonText('interactiveRebase', 'rebaseModeKeywords')),
    steps: [
      s('scope', copy[mode].title, copy[mode].description, '[data-tutorial="graph"]', { prepare: rebaseRecipe(mode) }),
      ...rebaseStartingSteps(mode),
      ...rebaseReviewSteps(mode),
      ...rebaseResultSteps(mode),
    ],
  };
}
export const TUTORIAL_REBASE_LESSONS = (['review', 'reword', 'squash', 'fixup', 'drop', 'reorder'] as const).map(build);
