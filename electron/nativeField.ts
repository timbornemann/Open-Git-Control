import { NativeMessageError } from '../src/shared/nativeTranslation';
import type { TranslationVariables } from '../src/shared/catalogTranslation';
import type { nativeCatalogs } from '../src/shared/localization/nativeCatalogs';

type FieldKey = keyof typeof nativeCatalogs.en.fields;
type FieldReference = { key: FieldKey; variables?: TranslationVariables };
export type NativeField = string | FieldReference;
export const nativeField = (key: FieldKey, variables?: TranslationVariables): FieldReference => ({ key, variables });

// Keep application field names translatable until the error is displayed. Preserve
// a caller's own label verbatim and allocate a nested error only on the failure path.
export const fieldArgument = (field: NativeField): string | NativeMessageError =>
  typeof field === 'string' ? field : new NativeMessageError('fields.' + field.key, field.variables);
