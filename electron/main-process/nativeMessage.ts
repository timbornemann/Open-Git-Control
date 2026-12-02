import { NativeMessageError, nativeText } from '../../src/shared/nativeTranslation';
import type { AppLanguage } from '../../src/shared/languages';
import type { TranslationVariables } from '../../src/shared/catalogTranslation';
import { UtilityError, localizeUtilityError } from '../../src/shared/utilityMessages';
import { readNativeLanguage } from './settingsFile';

export { readNativeLanguage };
export const nativeMessage = (key: string, variables?: TranslationVariables): string => nativeText(readNativeLanguage(), key, variables);

export function nativeErrorMessage(error: unknown, language?: AppLanguage): string {
  if (error instanceof NativeMessageError) {
    const selected = language ?? readNativeLanguage();
    return error.format(selected, (cause) => nativeErrorMessage(cause, selected));
  }
  if (error instanceof UtilityError) return localizeUtilityError(error, language ?? readNativeLanguage());
  return error instanceof Error ? error.message : String(error);
}
