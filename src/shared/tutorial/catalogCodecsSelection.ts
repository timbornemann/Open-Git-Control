import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialText, ToolExample } from './types';
import {
  selectionStep as s,
  textRecipe,
  exactSelection,
  selectRule,
  toolValue,
  toolContent,
  textSaved,
  tool,
  toolGroup,
  c,
  row,
  viewer,
  editor,
  element,
} from './textLessonHelpers';
const p = (saved: ToolExample = 'selection-base', options: Parameters<typeof textRecipe>[1] = {}) => textRecipe(saved, options);
type Operation = { id: string; before: ToolExample; after: ToolExample; end: number; selected: string; title: TutorialText; description: TutorialText };
const operations: Operation[] = [
  {
    id: 'base64-encode',
    before: 'selection-base',
    after: 'selection-base64',
    end: 11,
    selected: 'Café',
    title: lessonText('codecsSelection', 'base64EncodeTitle'),
    description: lessonText('codecsSelection', 'base64EncodeDescription'),
  },
  {
    id: 'base64-decode',
    before: 'selection-base64',
    after: 'selection-base',
    end: 15,
    selected: 'Q2Fmw6k=',
    title: lessonText('codecsSelection', 'base64DecodeTitle'),
    description: lessonText('codecsSelection', 'base64DecodeDescription'),
  },
  {
    id: 'url-encode',
    before: 'selection-base',
    after: 'selection-url',
    end: 11,
    selected: 'Café',
    title: lessonText('codecsSelection', 'urlEncodeTitle'),
    description: lessonText('codecsSelection', 'urlEncodeDescription'),
  },
  {
    id: 'url-decode',
    before: 'selection-url',
    after: 'selection-base',
    end: 16,
    selected: 'Caf%C3%A9',
    title: lessonText('codecsSelection', 'urlDecodeTitle'),
    description: lessonText('codecsSelection', 'urlDecodeDescription'),
  },
];
function operationSteps(operation: Operation) {
  const selection = exactSelection(7, operation.end);
  return [
    s(operation.id + '-purpose', operation.title, operation.description, editor, { prepare: p(operation.before) }),
    s(
      operation.id + '-select',
      lessonText('codecsSelection', 'selectTitle', { selected: operation.selected }),
      lessonText('codecsSelection', 'selectDescription', { selected: operation.selected }),
      editor,
      { prepare: p(operation.before), completion: selectRule(operation.before, 7, operation.end) },
    ),
    s(operation.id + '-menu', lessonText('codecsSelection', 'menuTitle'), lessonText('codecsSelection', 'menuDescription'), c('file-tools'), {
      prepare: p(operation.before, { selection }),
      completion: element(toolGroup('codecs')),
    }),
    s(operation.id + '-scope', lessonText('codecsSelection', 'scopeTitle'), lessonText('codecsSelection', 'scopeDescription'), toolGroup('codecs'), {
      prepare: p(operation.before, { selection, menu: true }),
    }),
    s(operation.id + '-group', lessonText('codecsSelection', 'groupTitle'), lessonText('codecsSelection', 'groupDescription'), toolGroup('codecs'), {
      prepare: p(operation.before, { selection, menu: true }),
      completion: element(tool(operation.id)),
    }),
    s(operation.id + '-apply', operation.title, lessonText('codecsSelection', 'applyDescription', { description: operation.description }), tool(operation.id), {
      prepare: p(operation.before, { selection, group: 'codecs' }),
      completion: toolValue(operation.after),
    }),
    s(operation.id + '-result', lessonText('codecsSelection', 'resultTitle'), lessonText('codecsSelection', 'resultDescription'), editor, {
      prepare: p(operation.before, { draft: operation.after }),
    }),
    s(operation.id + '-save', lessonText('codecsSelection', 'saveTitle'), lessonText('codecsSelection', 'saveDescription'), c('save-file'), {
      prepare: p(operation.before, { draft: operation.after }),
      completion: textSaved(operation.after, 'selection-base'),
    }),
  ];
}
export const TUTORIAL_CODECS_SELECTION: TutorialChapter = {
  id: 'codecs-selection',
  section: 'repo',
  title: lessonText('codecsSelection', 'codecsSelectionTitle'),
  description: lessonText('codecsSelection', 'codecsSelectionDescription'),
  question: lessonText('codecsSelection', 'codecsSelectionQuestion'),
  keywords: tutorialKeywords(lessonText('codecsSelection', 'codecsSelectionKeywords')),
  steps: [
    s('overview', lessonText('codecsSelection', 'overviewTitle'), lessonText('codecsSelection', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('codecsSelection', 'openTitle'), lessonText('codecsSelection', 'openDescription'), row(), {
      completion: element(`${viewer} ${editor}`),
    }),
    ...operations.flatMap(operationSteps),
    s('close', lessonText('codecsSelection', 'closeTitle'), lessonText('codecsSelection', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('codecsSelection', 'finishTitle'), lessonText('codecsSelection', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('selection-base') }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'README.md' })),
};
