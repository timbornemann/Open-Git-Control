import { formatJsonSchemaIssue } from '@/shared/jsonSchemaIssues';
import { localizeUtilityError } from '@/shared/utilityMessages';
import { practiceLanguage, practiceText } from './practiceText';
import type { JsonSchemaValidationRequest } from '@/shared/ipc/jsonSchemaValidation';
import { JSON_SCHEMA_MAX_SOURCE_CHARS, JSON_SCHEMA_MAX_SCHEMA_CHARS } from '@/shared/ipc/jsonSchemaValidation';
import type { IpcResult } from '@/types/ipc';
import { parseJsonText } from '@/shared/jsonText';
import { canonicalJsonValue as canonical } from '@/shared/tutorial/jsonExerciseValue';
import { structuredText } from './demoStructuredExamples';
import { validateObject, validateContract } from './generated/practice-schema.mjs';

const contractKey = canonical(parseJsonText(structuredText('schema-contract', 'en')));

/** Precompiled by Ajv: real input checks without runtime code generation, I/O or native IPC. */
export async function validateDemoJsonSchema(request: JsonSchemaValidationRequest, language = practiceLanguage()): Promise<IpcResult<string[]>> {
  try {
    if (
      !request ||
      typeof request.source !== 'string' ||
      typeof request.schemaSource !== 'string' ||
      request.source.length > JSON_SCHEMA_MAX_SOURCE_CHARS ||
      request.schemaSource.length > JSON_SCHEMA_MAX_SCHEMA_CHARS
    )
      throw new Error(practiceText('invalidOrOversizedValidationRequest', language));
    const schema = parseJsonText(request.schemaSource);
    const source = parseJsonText(request.source);
    const key = canonical(schema);
    const validate = key === contractKey ? validateContract : key === '{"type":"object"}' ? validateObject : null;
    if (!validate) return { success: false, error: practiceText('practiceModeSupportsTheDefaultSchemaAndThe', language) };
    const valid = validate(source);
    const issues = valid ? [] : (validate.errors || []).map((error) => formatJsonSchemaIssue(error, language));
    return { success: true, data: issues };
  } catch (error) {
    return { success: false, error: localizeUtilityError(error, language) };
  }
}
