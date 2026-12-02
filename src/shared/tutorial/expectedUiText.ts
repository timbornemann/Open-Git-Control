import { lessonVariables } from './messages';
import { translateCatalog } from '../catalogTranslation';
import { commonCatalogs } from '../localization/commonCatalogs';
import { uiCatalogs } from '../localization/uiCatalogs';
import { forTutorialLanguages, type TutorialText } from './types';

// A completion rule observes the actual app receipt. Both sides use the same translation.
export function expectedUiText(domain: 'common' | 'ui', key: string, variables?: Record<string, string | TutorialText>): TutorialText {
  const catalogs = domain === 'common' ? commonCatalogs : uiCatalogs;
  return forTutorialLanguages((language) => {
    return translateCatalog(catalogs, language, key, variables && lessonVariables(language, variables));
  });
}
