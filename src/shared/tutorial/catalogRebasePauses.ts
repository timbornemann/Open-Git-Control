import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText } from './types';
import { rebaseStep as s } from './rebaseLessonHelpers';
import { rebasePauseRecipe } from './rebasePauseLessonHelpers';
import { rebasePauseStartingSteps } from './rebasePauseStartingSteps';
import { rebaseEditFileSteps } from './rebaseEditFileSteps';
import { rebaseEditAmendSteps } from './rebaseEditAmendSteps';
import { rebaseConflictSteps } from './rebaseConflictSteps';
import { rebasePauseResultSteps } from './rebasePauseResultSteps';
import { TUTORIAL_REBASE_ABORT } from './catalogRebaseAbort';
type Kind = 'edit' | 'staged' | 'conflict';
const copy: Record<Kind, { title: TutorialText; description: TutorialText; question: TutorialText }> = {
  edit: {
    title: lessonText('rebasePauses', 'editTitle'),
    description: lessonText('rebasePauses', 'editDescription'),
    question: lessonText('rebasePauses', 'editQuestion'),
  },
  staged: {
    title: lessonText('rebasePauses', 'stagedTitle'),
    description: lessonText('rebasePauses', 'stagedDescription'),
    question: lessonText('rebasePauses', 'stagedQuestion'),
  },
  conflict: {
    title: lessonText('rebasePauses', 'conflictTitle'),
    description: lessonText('rebasePauses', 'conflictDescription'),
    question: lessonText('rebasePauses', 'conflictQuestion'),
  },
};
function build(kind: Kind): TutorialChapter {
  return {
    id: 'rebase-' + kind,
    section: 'repo',
    ...copy[kind],
    keywords: tutorialKeywords(lessonText('rebasePauses', 'rebaseKindKeywords', { kind })),
    steps: [
      s('scope', copy[kind].title, copy[kind].description, '[data-tutorial="graph"]', { prepare: rebasePauseRecipe(kind) }),
      ...rebasePauseStartingSteps(kind),
      ...(kind === 'conflict' ? rebaseConflictSteps() : rebaseEditFileSteps(kind)),
      ...(kind === 'edit' ? rebaseEditAmendSteps() : []),
      ...rebasePauseResultSteps(kind),
    ],
  };
}
export const TUTORIAL_REBASE_PAUSES = [...(['edit', 'staged', 'conflict'] as const).map(build), TUTORIAL_REBASE_ABORT];
