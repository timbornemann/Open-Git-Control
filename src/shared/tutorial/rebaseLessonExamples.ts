import { forTutorialLanguages, tutorialText } from './types';
import { lessonText } from './messages';
import type { TutorialText } from './types';
import { practiceCommitHash as hash } from './exampleGitIds';
import { REWORD_ORIGINAL_TITLE } from './rewordLessonExamples';
import { AMEND_ORIGINAL_SUBJECT } from './amendLessonExamples';
export type RebaseLessonMode = 'review' | 'reword' | 'squash' | 'fixup' | 'drop' | 'reorder';
export const REBASE_REWORD_TITLE: TutorialText = lessonText('rebaseLessonExamples', 'rebaseRewordTitle');
export const REBASE_LICENSE_TITLE: TutorialText = lessonText('rebaseLessonExamples', 'rebaseLicenseTitle');
export function rebaseTodo(mode: RebaseLessonMode, original = false): TutorialText {
  return forTutorialLanguages((language) => {
    const source = mode === 'reorder' ? tutorialText(REBASE_LICENSE_TITLE, language) : tutorialText(REWORD_ORIGINAL_TITLE, language);
    const first =
      (mode === 'reword' && !original ? 'reword' : 'pick') +
      ' ' +
      hash(3) +
      ' ' +
      (mode === 'reword' && !original ? tutorialText(REBASE_REWORD_TITLE, language) : source);
    const second =
      (!original && ['squash', 'fixup', 'drop'].includes(mode) ? mode : 'pick') + ' ' + hash(4) + ' ' + tutorialText(AMEND_ORIGINAL_SUBJECT, language);
    return mode === 'reorder' && !original ? second + '\n' + first : first + '\n' + second;
  });
}
export const rebaseResultNumber = (mode: RebaseLessonMode) => (mode === 'review' ? 4 : mode === 'drop' ? 3 : ['squash', 'fixup'].includes(mode) ? 5 : 6);
