import type { AppLanguage } from '../languages';
import { formatJsonSchemaIssue } from '../jsonSchemaIssues';
import { forTutorialLanguages } from './types';
import { parserFeedback } from './parserFeedback';
import { expectedUiText } from './expectedUiText';
import { lessonText } from './messages';
import type { TutorialCompletion, TutorialStep, StructuredExample, TutorialPreparationAction } from './types';
import { jsonRecipe, jsonContent, jsonValue, c, tool, toolGroup } from './structuredLessonHelpers';
export { jsonStep as s, jsonRecipe as p, jsonRow, jsonViewer, jsonValue, jsonContent, c, tool, toolGroup, editor, element } from './structuredLessonHelpers';
export { dialog, confirmDialog, cancelDialog } from './stagingLessonHelpers';
export const schemaField = '[data-dialog-field="schema"] textarea';
const confirm = '.dialog-modal [data-dialog-action="confirm"]';
export const schemaIssue = (index: number) => `.dialog-modal .dialog-context-list dd:nth-of-type(${index})`;
const schemaFailures = [
  { keyword: 'additionalProperties', instancePath: '', params: { additionalProperty: 'extra' } },
  { keyword: 'type', instancePath: '/name', params: { type: 'string' } },
  { keyword: 'minimum', instancePath: '/z', params: { comparison: '>=', limit: 0 } },
  { keyword: 'minimum', instancePath: '/items/0/id', params: { comparison: '>=', limit: 1 } },
  { keyword: 'type', instancePath: '/items/0/active', params: { type: 'boolean' } },
];
export const schemaIssues = (language: AppLanguage) => schemaFailures.map((failure) => formatJsonSchemaIssue(failure, language));
export const schemaDialog = (draft?: StructuredExample, schema?: StructuredExample, result = false): NonNullable<TutorialStep['prepare']> => {
  const actions: TutorialPreparationAction[] = [
    ...(draft ? [{ fill: { selector: c('file-editor'), value: jsonContent(draft) } }, { waitFor: '.file-viewer[data-dirty="true"]' }] : []),
    { click: c('file-tools') },
    { click: toolGroup('json') },
    { click: tool('json-schema') },
    { waitValue: { selector: schemaField, value: lessonText('schemaLessonHelpers', 'waitValueValue') } },
    ...(schema ? [{ fill: { selector: schemaField, value: jsonContent(schema) } }] : []),
    ...(result ? [{ click: confirm }] : []),
  ];
  return { ...jsonRecipe(), actions, ready: result ? schemaIssue(5) : schemaField };
};
export const schemaResult: TutorialCompletion = {
  kind: 'all',
  conditions: schemaFailures.map((failure, index) => ({
    kind: 'text',
    selector: schemaIssue(index + 1),
    value: forTutorialLanguages((language) => formatJsonSchemaIssue(failure, language)),
  })),
};
export const schemaSuccess: TutorialCompletion = {
  kind: 'all',
  conditions: [
    jsonValue('base'),
    { kind: 'feedback', trigger: confirm, message: expectedUiText('ui', 'workingDirectoryFileTools.jsonMatchesTheSchema'), error: false },
  ],
};
export const schemaSyntaxError: TutorialCompletion = {
  kind: 'all',
  conditions: [jsonValue('base'), { kind: 'feedback', trigger: confirm, message: parserFeedback.invalidJson, error: true }],
};
export const schemaClosed = (draft: StructuredExample): TutorialCompletion => ({
  kind: 'all',
  conditions: [{ kind: 'absent', selector: '.dialog-modal' }, jsonValue(draft)],
});
