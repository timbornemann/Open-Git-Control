import type { ErrorObject } from 'ajv';
import type { AppLanguage } from './languages';
import { utilsCatalogs } from './localization/utilsCatalogs';
import { utilityText } from './utilityMessages';

type SchemaIssue = Pick<ErrorObject, 'keyword' | 'instancePath' | 'params' | 'message'>;

function issueKey({ keyword, params }: SchemaIssue): string {
  switch (keyword) {
    case 'minimum':
    case 'maximum':
    case 'exclusiveMinimum':
    case 'exclusiveMaximum':
      return 'comparison';
    case 'items':
    case 'additionalItems':
    case 'unevaluatedItems':
      return 'maxItems';
    case 'contains':
      return params.maxContains === undefined ? 'contains' : 'containsRange';
    case 'dependencies':
    case 'dependentRequired':
      return params.depsCount === 1 ? 'dependency' : 'dependencies';
    case 'false schema':
      return 'falseSchema';
    default:
      return keyword;
  }
}

// JSON pointers, schema property names and literal values are data, in every language.
export function formatJsonSchemaIssue(error: SchemaIssue, language: AppLanguage): string {
  const key = issueKey(error);
  const vars = Object.fromEntries(Object.entries(error.params).map(([name, value]) => [name, typeof value === 'number' ? value : String(value)]));
  const detail = Object.hasOwn(utilsCatalogs.en.jsonSchemaIssue, key) ? utilityText(language, 'jsonSchemaIssue.' + key, vars) : error.message || error.keyword;
  return utilityText(language, 'jsonSchemaIssue.location', { path: error.instancePath || '$', detail });
}
