import { parserFeedback } from './parserFeedback';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialCompletion, TutorialText } from './types';
import {
  jsonStep as s,
  jsonRecipe as p,
  jsonValue,
  jsonContent,
  jsonRow,
  jsonViewer,
  jsonSelectionRule,
  jsonCopied,
  c,
  editor,
  element,
  tool,
} from './structuredLessonHelpers';
import { structuredMenu as menu, structuredFeedback as feedback } from './structuredToolLessonHelpers';
const unchanged: TutorialCompletion = {
  kind: 'working-tree',
  staged: [],
  unstaged: [],
  untracked: [],
  content: [
    { path: 'config.json', source: 'worktree', value: jsonContent('base') },
    { path: 'config.json', source: 'index', value: jsonContent('base') },
  ],
};
const operations: { id: string; title: TutorialText; description: TutorialText }[] = [
  {
    id: 'json-format',
    title: lessonText('jsonErrors', 'jsonFormatTitle'),
    description: lessonText('jsonErrors', 'jsonFormatDescription'),
  },
  {
    id: 'json-minify',
    title: lessonText('jsonErrors', 'jsonMinifyTitle'),
    description: lessonText('jsonErrors', 'jsonMinifyDescription'),
  },
  {
    id: 'json-sort',
    title: lessonText('jsonErrors', 'jsonSortTitle'),
    description: lessonText('jsonErrors', 'jsonSortDescription'),
  },
  {
    id: 'json-path',
    title: lessonText('jsonErrors', 'jsonPathTitle'),
    description: lessonText('jsonErrors', 'jsonPathDescription'),
  },
];
export const TUTORIAL_JSON_ERRORS: TutorialChapter = {
  id: 'json-errors',
  section: 'repo',
  title: lessonText('jsonErrors', 'jsonErrorsTitle'),
  description: lessonText('jsonErrors', 'jsonErrorsDescription'),
  question: lessonText('jsonErrors', 'jsonErrorsQuestion'),
  keywords: tutorialKeywords(lessonText('jsonErrors', 'jsonErrorsKeywords')),
  steps: [
    s('tree', lessonText('jsonErrors', 'treeTitle'), lessonText('jsonErrors', 'treeDescription'), c('open-files')),
    s('open', lessonText('jsonErrors', 'openTitle'), lessonText('jsonErrors', 'openDescription'), jsonRow, {
      completion: element(jsonViewer),
    }),
    s('invalid', lessonText('jsonErrors', 'invalidTitle'), lessonText('jsonErrors', 'invalidDescription'), editor, {
      prepare: p(),
      completion: jsonValue('json-invalid'),
    }),
    ...operations.flatMap((operation) => [
      s(operation.id + '-purpose', operation.title, operation.description, editor, { prepare: p('base', { draft: 'json-invalid' }) }),
      ...menu(operation.id, 'config.json', 'base', 'json', operation.id, 'json-invalid'),
      s(operation.id + '-error', operation.title, lessonText('jsonErrors', 'errorDescription'), tool(operation.id), {
        prepare: p('base', { draft: 'json-invalid', group: true }),
        completion: {
          kind: 'all',
          conditions: [
            feedback(operation.id, parserFeedback.invalidJson, true, 'json-invalid'),
            unchanged,
            ...(operation.id === 'json-path' ? [{ kind: 'clipboard' as const, value: ['', ''] as const }] : []),
          ],
        },
      }),
    ]),
    s('repair', lessonText('jsonErrors', 'repairTitle'), lessonText('jsonErrors', 'repairDescription'), editor, {
      prepare: p('base', { draft: 'json-invalid' }),
      completion: { kind: 'all', conditions: [jsonValue('base'), unchanged] },
    }),
    s('select', lessonText('jsonErrors', 'selectTitle'), lessonText('jsonErrors', 'selectDescription'), editor, {
      prepare: p(),
      completion: jsonSelectionRule(15, 18),
    }),
    ...menu('retry', 'config.json', 'base', 'json', 'json-path').map((step) => ({
      ...step,
      prepare: { ...step.prepare, selection: { selector: editor, from: 15, to: 18 } },
    })),
    s('copy', lessonText('jsonErrors', 'copyTitle'), lessonText('jsonErrors', 'copyDescription'), tool('json-path'), {
      prepare: p('base', { group: true, selection: { selector: editor, from: 15, to: 18 } }),
      completion: jsonCopied('$.name'),
    }),
    s('result', lessonText('jsonErrors', 'resultTitle'), lessonText('jsonErrors', 'resultDescription'), editor, { prepare: p() }),
    s('close', lessonText('jsonErrors', 'closeTitle'), lessonText('jsonErrors', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: jsonViewer },
    }),
    s('finish', lessonText('jsonErrors', 'finishTitle'), lessonText('jsonErrors', 'finishDescription'), c('open-files'), { prepare: {} }),
  ],
};
