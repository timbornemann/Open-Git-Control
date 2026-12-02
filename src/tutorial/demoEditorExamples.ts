import type { EditorExample, TutorialText } from '@/shared/tutorial/types';
import { forTutorialLanguages } from '@/shared/tutorial/types';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
const pair = (key: EditorExample): TutorialText => forTutorialLanguages((language) => practiceCatalogs[language].files['editor-readme'][key]);
export const EDITOR_CONTENT = {
  head: pair('head'),
  edited: pair('edited'),
  draft: pair('draft'),
  index: pair('index'),
  work: pair('work'),
  'index-edited': pair('index-edited'),
} satisfies Record<EditorExample, TutorialText>;
