import { CatalogError, translateCatalog, type CatalogTranslateFn, type TranslationVariables } from './shared/catalogTranslation';
import { DEFAULT_LANGUAGE, getLocale, mapLanguages, normalizeAppLanguage, type AppLanguage } from './shared/languages';
import { commonCatalogs } from './shared/localization/commonCatalogs';
import { nativeCatalogs } from './shared/localization/nativeCatalogs';
import { uiCatalogs } from './shared/localization/uiCatalogs';
import { utilsCatalogs } from './shared/localization/utilsCatalogs';

export { getLocale, type AppLanguage } from './shared/languages';
export type { CatalogTranslateFn, TranslationVariables } from './shared/catalogTranslation';

export type I18nContextValue = {
  language: AppLanguage;
  locale: string;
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

export const getDocumentLanguage = (): AppLanguage => normalizeAppLanguage(typeof document === 'undefined' ? undefined : document.documentElement?.lang);

export const createLanguageTranslations = (language: AppLanguage = DEFAULT_LANGUAGE): I18nContextValue => ({
  language,
  locale: getLocale(language),
  t: (key, variables) => translateFromCatalog(language, key, variables),
});

export const createMessageError = (key: string, variables?: TranslationVariables): CatalogError =>
  new CatalogError(key, translateFromCatalog(getDocumentLanguage(), key, variables), variables);
