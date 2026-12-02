import type { AppLanguage } from './languages';
import { CatalogError, translateCatalog, type TranslationVariables } from './catalogTranslation';
import { nativeCatalogs } from './localization/nativeCatalogs';

export const nativeText = (language: AppLanguage, key: string, variables?: TranslationVariables): string =>
  translateCatalog(nativeCatalogs, language, key, variables);

type NativeArguments = Record<string, TranslationVariables[string] | Error>;

const resolveArguments = (args: NativeArguments | undefined, format: (error: Error) => string): TranslationVariables | undefined =>
  args && Object.fromEntries(Object.entries(args).map(([name, value]) => [name, value instanceof Error ? format(value) : value]));

/** Keep the English message available to Git and policy checks until the error is presented. */
export class NativeMessageError extends CatalogError {
  constructor(
    readonly nativeKey: string,
    private readonly args?: NativeArguments,
  ) {
    const diagnosticArgs = resolveArguments(args, (error) => error.message);
    super('native.' + nativeKey, nativeText('en', nativeKey, diagnosticArgs), diagnosticArgs);
  }

  format(language: AppLanguage, formatCause: (error: Error) => string): string {
    return nativeText(language, this.nativeKey, resolveArguments(this.args, formatCause));
  }
}
