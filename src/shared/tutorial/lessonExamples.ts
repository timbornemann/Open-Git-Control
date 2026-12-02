import { lessonText } from './messages';
import type { TutorialCommitSetup, TutorialText } from './types';

export const COMMIT_MESSAGE: TutorialText = lessonText('lessonExamples', 'commitMessage');
export const COMMIT_DESCRIPTION: TutorialText = lessonText('lessonExamples', 'commitDescription');
export const COMMIT_TITLE: TutorialText = lessonText('lessonExamples', 'commitTitle', { commitMessage: COMMIT_MESSAGE });
export function commitSetup(stage: number): TutorialCommitSetup {
  return {
    subject:
      stage === 0
        ? ['', '']
        : stage === 1
          ? lessonText('lessonExamples', 'subject')
          : stage === 2
            ? lessonText('lessonExamples', 'subjectDocsLernen')
            : COMMIT_TITLE,
    ...(stage >= 4 ? { description: COMMIT_DESCRIPTION } : {}),
    signoff: stage >= 5,
  };
}
