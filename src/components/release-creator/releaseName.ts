import { translateFromCatalog } from '@/i18nCore';
import { APP_LANGUAGES, type AppLanguage } from '@/shared/languages';

export const suggestedReleaseName = (tag: string, language: AppLanguage) => translateFromCatalog(language, 'ui.releaseCreator.suggestedName', { tag });

// A draft may have been started before switching the interface language.
export const isSuggestedReleaseName = (name: string, tag: string) => APP_LANGUAGES.some((language) => suggestedReleaseName(tag, language) === name);
