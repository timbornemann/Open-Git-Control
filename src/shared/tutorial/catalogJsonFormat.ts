import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter, TutorialText, StructuredExample } from './types';
import {
  jsonStep as s,
  jsonRecipe as p,
  jsonRow,
  jsonViewer,
  jsonPath,
  jsonContent,
  jsonValue,
  jsonSaved,
  c,
  editor,
  tool,
  toolGroup,
  element,
} from './structuredLessonHelpers';
type Operation = { id: string; before: StructuredExample; after: StructuredExample; title: TutorialText; description: TutorialText };
const operations: Operation[] = [
  {
    id: 'json-format',
    before: 'base',
    after: 'formatted',
    title: lessonText('jsonFormat', 'jsonFormatTitle'),
    description: lessonText('jsonFormat', 'jsonFormatDescription'),
  },
  {
    id: 'json-minify',
    before: 'formatted',
    after: 'base',
    title: lessonText('jsonFormat', 'jsonMinifyTitle'),
    description: lessonText('jsonFormat', 'jsonMinifyDescription'),
  },
  {
    id: 'json-sort',
    before: 'base',
    after: 'sorted',
    title: lessonText('jsonFormat', 'jsonSortTitle'),
    description: lessonText('jsonFormat', 'jsonSortDescription'),
  },
];
function operationSteps(operation: Operation) {
  return [
    s(operation.id + '-purpose', operation.title, operation.description, editor, { prepare: p(operation.before) }),
    s(operation.id + '-menu', lessonText('jsonFormat', 'menuTitle'), lessonText('jsonFormat', 'menuDescription'), c('file-tools'), {
      prepare: p(operation.before),
      completion: element(toolGroup('json')),
    }),
    s(operation.id + '-group', lessonText('jsonFormat', 'groupTitle'), lessonText('jsonFormat', 'groupDescription'), toolGroup('json'), {
      prepare: p(operation.before, { menu: true }),
      completion: element(tool(operation.id)),
    }),
    s(operation.id + '-apply', operation.title, lessonText('jsonFormat', 'applyDescription', { description: operation.description }), tool(operation.id), {
      prepare: p(operation.before, { group: true }),
      completion: jsonValue(operation.after),
    }),
    s(operation.id + '-draft', lessonText('jsonFormat', 'draftTitle'), lessonText('jsonFormat', 'draftDescription'), editor, {
      prepare: p(operation.before, { draft: operation.after }),
    }),
    s(operation.id + '-save', lessonText('jsonFormat', 'saveTitle'), lessonText('jsonFormat', 'saveDescription'), c('save-file'), {
      prepare: p(operation.before, { draft: operation.after }),
      completion: jsonSaved(operation.after),
    }),
  ];
}
export const TUTORIAL_JSON_FORMAT: TutorialChapter = {
  id: 'json-formatting',
  section: 'repo',
  title: lessonText('jsonFormat', 'jsonFormattingTitle'),
  description: lessonText('jsonFormat', 'jsonFormattingDescription'),
  question: lessonText('jsonFormat', 'jsonFormattingQuestion'),
  keywords: tutorialKeywords(lessonText('jsonFormat', 'jsonFormattingKeywords')),
  steps: [
    s('overview', lessonText('jsonFormat', 'overviewTitle'), lessonText('jsonFormat', 'overviewDescription'), jsonRow, { continue: false }),
    s('open', lessonText('jsonFormat', 'openTitle'), lessonText('jsonFormat', 'openDescription'), jsonRow, { completion: element(`${jsonViewer} ${editor}`) }),
    s('object', lessonText('jsonFormat', 'objectTitle'), lessonText('jsonFormat', 'objectDescription'), editor, { prepare: p() }),
    s('list', lessonText('jsonFormat', 'listTitle'), lessonText('jsonFormat', 'listDescription'), editor, { prepare: p() }),
    ...operations.flatMap(operationSteps),
    s('result', lessonText('jsonFormat', 'resultTitle'), lessonText('jsonFormat', 'resultDescription'), editor, { prepare: p('sorted') }),
    s('close', lessonText('jsonFormat', 'closeTitle'), lessonText('jsonFormat', 'closeDescription'), c('close-file'), {
      prepare: p('sorted'),
      completion: { kind: 'absent', selector: jsonViewer },
    }),
    s('finish', lessonText('jsonFormat', 'finishTitle'), lessonText('jsonFormat', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: jsonPath, content: jsonContent('sorted') }] },
    }),
  ],
};
