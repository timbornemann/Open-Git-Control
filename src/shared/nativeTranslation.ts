import type { AppLanguage } from './languages';
import { translateCatalog, type TranslationVariables } from './catalogTranslation';
import { nativeCatalogs } from './localization/nativeCatalogs';

export const nativeText = (language: AppLanguage, key: string, variables?: TranslationVariables): string =>
  translateCatalog(nativeCatalogs, language, key, variables);
