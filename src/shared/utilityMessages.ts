import { CatalogError, translateCatalog, type CatalogTranslateFn, type TranslationVariables } from './catalogTranslation';
import { DEFAULT_LANGUAGE, type AppLanguage } from './languages';
import { utilsCatalogs } from './localization/utilsCatalogs';

export { CatalogError } from './catalogTranslation';

export const utilityText = (language: AppLanguage, key: string, variables?: TranslationVariables): string =>
  translateCatalog(utilsCatalogs, language, key, variables);

export class UtilityError extends CatalogError {
  constructor(
    readonly utilityKey: string,
    variables?: TranslationVariables,
  ) {
    super('utils.' + utilityKey, utilityText(DEFAULT_LANGUAGE, utilityKey, variables), variables);
  }
}

export const localizeError = (error: unknown, t: CatalogTranslateFn): string =>
  error instanceof CatalogError ? t(error.key, error.variables) : error instanceof Error ? error.message : String(error);

export const localizeUtilityError = (error: unknown, language: AppLanguage): string =>
  error instanceof UtilityError ? utilityText(language, error.utilityKey, error.variables) : error instanceof Error ? error.message : String(error);
