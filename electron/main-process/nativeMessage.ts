import { nativeText } from '../../src/shared/nativeTranslation';
import type { TranslationVariables } from '../../src/shared/catalogTranslation';
import { readNativeLanguage } from './settingsFile';

export { readNativeLanguage };
export const nativeMessage = (key: string, variables?: TranslationVariables): string => nativeText(readNativeLanguage(), key, variables);
