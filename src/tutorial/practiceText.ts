import { translateCatalog, type TranslationVariables } from '@/shared/catalogTranslation';
import { DEFAULT_LANGUAGE, normalizeAppLanguage, type AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';

// Each practice window owns its document. Helpers without a repository use its launch language.
export const practiceLanguage = (): AppLanguage => (typeof document === 'undefined' ? DEFAULT_LANGUAGE : normalizeAppLanguage(document.documentElement.lang));
export const practiceText = (key: keyof typeof practiceCatalogs.en.messages, language = practiceLanguage(), variables?: TranslationVariables): string =>
  variables ? translateCatalog(practiceCatalogs, language, `messages.${key}`, variables) : practiceCatalogs[language].messages[key];
