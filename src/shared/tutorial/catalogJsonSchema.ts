import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, StructuredExample } from './types';
import {
  s,
  p,
  jsonRow,
  jsonViewer,
  jsonValue,
  jsonContent,
  c,
  tool,
  toolGroup,
  editor,
  element,
  schemaField,
  schemaDialog,
  schemaIssue,
  schemaResult,
  schemaSuccess,
  schemaSyntaxError,
  schemaClosed,
  dialog,
  confirmDialog,
  cancelDialog,
} from './schemaLessonHelpers';

const menu = (prefix: string, draft?: StructuredExample) => [
  s(prefix + '-menu', lessonText('jsonSchema', 'menuTitle'), lessonText('jsonSchema', 'menuDescription'), c('file-tools'), {
    prepare: p('base', { draft }),
    completion: element(toolGroup('json')),
  }),
  s(prefix + '-group', lessonText('jsonSchema', 'groupTitle'), lessonText('jsonSchema', 'groupDescription'), toolGroup('json'), {
    prepare: p('base', { draft, menu: true }),
    completion: element(tool('json-schema')),
  }),
  s(prefix + '-open', lessonText('jsonSchema', 'openTitle'), lessonText('jsonSchema', 'openDescription'), tool('json-schema'), {
    prepare: p('base', { draft, group: true }),
    completion: element(schemaField),
  }),
];
const enterContract = (id: string, draft?: StructuredExample) =>
  s(id, lessonText('jsonSchema', 'title'), lessonText('jsonSchema', 'description'), schemaField, {
    prepare: schemaDialog(draft),
    completion: { kind: 'value', selector: schemaField, value: jsonContent('schema-contract'), comparison: 'json' },
  });

export const TUTORIAL_JSON_SCHEMA: TutorialChapter = {
  id: 'json-schema',
  section: 'repo',
  title: lessonText('jsonSchema', 'jsonSchemaTitle'),
  description: lessonText('jsonSchema', 'jsonSchemaDescription'),
  question: lessonText('jsonSchema', 'jsonSchemaQuestion'),
  keywords: tutorialKeywords(lessonText('jsonSchema', 'jsonSchemaKeywords')),
  steps: [
    s('tree', lessonText('jsonSchema', 'treeTitle'), lessonText('jsonSchema', 'treeDescription'), c('open-files')),
    s('open', lessonText('jsonSchema', 'openTitleOpenConfigJson'), lessonText('jsonSchema', 'openDescriptionClickConfigJsonInTheFileTree'), jsonRow, {
      completion: element(jsonViewer),
    }),
    ...menu('first'),
    s('dialog', lessonText('jsonSchema', 'dialogTitle'), lessonText('jsonSchema', 'dialogDescription'), dialog, { prepare: schemaDialog() }),
    s('cancel', lessonText('jsonSchema', 'cancelTitle'), lessonText('jsonSchema', 'cancelDescription'), cancelDialog, {
      prepare: schemaDialog(),
      completion: schemaClosed('base'),
    }),
    ...menu('project'),
    enterContract('contract'),
    s('required', lessonText('jsonSchema', 'requiredTitle'), lessonText('jsonSchema', 'requiredDescription'), schemaField, {
      prepare: schemaDialog(undefined, 'schema-contract'),
    }),
    s('types', lessonText('jsonSchema', 'typesTitle'), lessonText('jsonSchema', 'typesDescription'), schemaField, {
      prepare: schemaDialog(undefined, 'schema-contract'),
    }),
    s('validate', lessonText('jsonSchema', 'validateTitle'), lessonText('jsonSchema', 'validateDescription'), confirmDialog, {
      prepare: schemaDialog(undefined, 'schema-contract'),
      completion: schemaSuccess,
    }),
    s('success', lessonText('jsonSchema', 'successTitle'), lessonText('jsonSchema', 'successDescription'), editor, { prepare: p() }),
    s('edit-invalid', lessonText('jsonSchema', 'editInvalidTitle'), lessonText('jsonSchema', 'editInvalidDescription'), editor, {
      prepare: p(),
      completion: jsonValue('schema-failure'),
    }),
    ...menu('invalid', 'schema-failure'),
    enterContract('invalid-contract', 'schema-failure'),
    s('validate-invalid', lessonText('jsonSchema', 'validateInvalidTitle'), lessonText('jsonSchema', 'validateInvalidDescription'), confirmDialog, {
      prepare: schemaDialog('schema-failure', 'schema-contract'),
      completion: schemaResult,
    }),
    ...(
      [
        [lessonText('jsonSchema', 'jsonSchemaSteps'), lessonText('jsonSchema', 'jsonSchemaStepsThePathDenotesTheRootExtraIs')],
        [lessonText('jsonSchema', 'jsonSchemaStepsWrongTypeForName'), lessonText('jsonSchema', 'jsonSchemaStepsNameMustBeAstringTheNumber')],
        [lessonText('jsonSchema', 'jsonSchemaStepsValueBelowTheMinimum'), lessonText('jsonSchema', 'jsonSchemaStepsZIs1integersOfAtLeast')],
        [lessonText('jsonSchema', 'jsonSchemaStepsErrorInsideAlistEntry'), lessonText('jsonSchema', 'jsonSchemaStepsItems0idPointsToIdIn')],
        [lessonText('jsonSchema', 'jsonSchemaStepsAStringIsNotAboolean'), lessonText('jsonSchema', 'jsonSchemaStepsItems0activeContainsYesTheSchema')],
      ] as const
    ).map(([title, description], index) =>
      s('issue-' + (index + 1), title, description, schemaIssue(index + 1), {
        prepare: schemaDialog('schema-failure', 'schema-contract', true),
      }),
    ),
    s('close-issues', lessonText('jsonSchema', 'closeIssuesTitle'), lessonText('jsonSchema', 'closeIssuesDescription'), confirmDialog, {
      prepare: schemaDialog('schema-failure', 'schema-contract', true),
      completion: schemaClosed('schema-failure'),
    }),
    s('repair', lessonText('jsonSchema', 'repairTitle'), lessonText('jsonSchema', 'repairDescription'), editor, {
      prepare: p('base', { draft: 'schema-failure' }),
      completion: jsonValue('base'),
    }),
    ...menu('retry'),
    enterContract('retry-contract'),
    s('revalidate', lessonText('jsonSchema', 'revalidateTitle'), lessonText('jsonSchema', 'revalidateDescription'), confirmDialog, {
      prepare: schemaDialog(undefined, 'schema-contract'),
      completion: schemaSuccess,
    }),
    ...menu('syntax'),
    s('break-schema', lessonText('jsonSchema', 'breakSchemaTitle'), lessonText('jsonSchema', 'breakSchemaDescription'), schemaField, {
      prepare: schemaDialog(),
      completion: { kind: 'value', selector: schemaField, value: jsonContent('schema-invalid') },
    }),
    s('syntax-error', lessonText('jsonSchema', 'syntaxErrorTitle'), lessonText('jsonSchema', 'syntaxErrorDescription'), confirmDialog, {
      prepare: schemaDialog(undefined, 'schema-invalid'),
      completion: schemaSyntaxError,
    }),
    s('unchanged', lessonText('jsonSchema', 'unchangedTitle'), lessonText('jsonSchema', 'unchangedDescription'), editor, { prepare: p() }),
    s('close', lessonText('jsonSchema', 'closeTitle'), lessonText('jsonSchema', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: jsonViewer },
    }),
    s('finish', lessonText('jsonSchema', 'finishTitle'), lessonText('jsonSchema', 'finishDescription'), c('open-files'), { prepare: {} }),
  ],
};
