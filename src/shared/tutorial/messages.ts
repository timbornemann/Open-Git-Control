import { translateCatalog, type TranslationVariables } from '../catalogTranslation';
import type { AppLanguage } from '../languages';
import { tutorialCatalogs } from '../localization/tutorialCatalogs';
import { forTutorialLanguages, tutorialText, type TutorialText } from './types';

type TutorialCatalog = typeof tutorialCatalogs.en;
type LessonVariables = Record<string, string | number | TutorialText>;

export const lessonVariables = (language: AppLanguage, variables: LessonVariables): TranslationVariables =>
  Object.fromEntries(
    Object.entries(variables).map(([name, value]) => [name, typeof value === 'string' || typeof value === 'number' ? value : tutorialText(value, language)]),
  );

export function lessonText<Section extends keyof TutorialCatalog>(
  section: Section,
  key: keyof TutorialCatalog[Section],
  variables?: LessonVariables,
): TutorialText {
  return forTutorialLanguages((language) =>
    translateCatalog(tutorialCatalogs, language, section + '.' + String(key), variables && lessonVariables(language, variables)),
  );
}

// Search includes every installed language, including the original bilingual keyword lists.
export const tutorialKeywords = (terms: TutorialText) => [...new Set(terms)].join(' ');

export const tutorialUiText = (language: AppLanguage, key: keyof TutorialCatalog['interface'], variables?: TranslationVariables): string =>
  translateCatalog(tutorialCatalogs, language, 'interface.' + key, variables);
