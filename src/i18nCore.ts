import { translateCatalog, type CatalogTranslateFn, type TranslationVariables } from './shared/catalogTranslation';
import { DEFAULT_LANGUAGE, getLocale, mapLanguages, type AppLanguage } from './shared/languages';
import { commonCatalogs } from './shared/localization/commonCatalogs';
import { nativeCatalogs } from './shared/localization/nativeCatalogs';
import { uiCatalogs } from './shared/localization/uiCatalogs';
import { utilsCatalogs } from './shared/localization/utilsCatalogs';

export { getLocale, type AppLanguage } from './shared/languages';
export type { CatalogTranslateFn, TranslationVariables } from './shared/catalogTranslation';

export type TranslateFn = (deText: string, enText: string) => string;

export type I18nContextValue = {
  language: AppLanguage;
  locale: string;
  tr: TranslateFn;
  t: CatalogTranslateFn;
};

const catalogs = mapLanguages((language) => ({
  ...commonCatalogs[language],
  native: nativeCatalogs[language],
  ui: uiCatalogs[language],
  utils: utilsCatalogs[language],
}));

export const translateFromCatalog = (language: AppLanguage, key: string, variables?: TranslationVariables): string =>
  translateCatalog(catalogs, language, key, variables);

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
