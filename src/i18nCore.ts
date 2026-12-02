import { translateCatalog, type CatalogTranslateFn, type TranslationVariables } from './shared/catalogTranslation';
import { DEFAULT_LANGUAGE, getLocale, type AppLanguage } from './shared/languages';
import { commonCatalogs } from './shared/localization/commonCatalogs';

export { getLocale, type AppLanguage } from './shared/languages';
export type { CatalogTranslateFn, TranslationVariables } from './shared/catalogTranslation';

export type TranslateFn = (deText: string, enText: string) => string;

export type I18nContextValue = {
  language: AppLanguage;
  locale: string;
  tr: TranslateFn;
  t: CatalogTranslateFn;
};

export const translateFromCatalog = (language: AppLanguage, key: string, variables?: TranslationVariables): string =>
  translateCatalog(commonCatalogs, language, key, variables);

export const trByLanguage = (language: AppLanguage, deText: string, enText: string): string => {
  return language === 'en' ? enText : deText;
};

export const createLanguageTranslations = (language: AppLanguage = DEFAULT_LANGUAGE): I18nContextValue => ({
  language,
  locale: getLocale(language),
  tr: (deText, enText) => trByLanguage(language, deText, enText),
  t: (key, variables) => translateFromCatalog(language, key, variables),
});

export const getDefaultI18nContextValue = (): I18nContextValue => ({
  language: DEFAULT_LANGUAGE,
  locale: getLocale(DEFAULT_LANGUAGE),
  tr: (deText) => deText,
  t: (key, variables) => translateFromCatalog(DEFAULT_LANGUAGE, key, variables),
});
