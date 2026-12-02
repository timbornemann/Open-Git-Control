import { forTutorialLanguages, tutorialText } from './types';
import { lessonText } from './messages';
import type { TutorialText } from './types';
import { practiceCommitHash as hash } from './exampleGitIds';
import { rebaseTodo } from './rebaseLessonExamples';
import { mergeLicenseNote } from './mergeExamples';
export type RebasePauseKind = 'edit' | 'staged' | 'conflict' | 'abort';
export const isConflictRebaseLesson = (kind: RebasePauseKind) => kind === 'conflict' || kind === 'abort';
export function rebasePauseTodo(kind: RebasePauseKind): TutorialText {
  const original = rebaseTodo(isConflictRebaseLesson(kind) ? 'review' : 'reorder', true);
  return forTutorialLanguages((language) => tutorialText(original, language).replace(/^pick /, isConflictRebaseLesson(kind) ? 'drop ' : 'edit '));
}
const license =
  'MIT License\n\nCopyright (c) 2026 OGC-Lernprojekt\n\nBeispieldatei für die interaktive Einführung. / Sample file for the interactive introduction.\n';
export const REBASE_LICENSE_EDIT: TutorialText = lessonText('rebasePauseExamples', 'rebaseLicenseEdit', { license, mergeLicenseNote });
export const REBASE_EDIT_MESSAGE: TutorialText = lessonText('rebasePauseExamples', 'rebaseEditMessage');
export const REBASE_EDIT_DESCRIPTION: TutorialText = lessonText('rebasePauseExamples', 'rebaseEditDescription');
export const REBASE_EDIT_TITLE: TutorialText = forTutorialLanguages((language) => 'docs(lernen): ' + tutorialText(REBASE_EDIT_MESSAGE, language));
export const REBASE_ABORT_DRAFT: TutorialText = lessonText('rebasePauseExamples', 'rebaseAbortDraft');
export const rebaseOriginalMain = '.commit-row[data-commit-hash="' + hash(4) + '"] .commit-refs';
