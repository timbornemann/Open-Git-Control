import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialText, ToolExample } from './types';
import { toolStep as s, toolRecipe, toolContent, toolValue, savedTool, tool, toolGroup, c, row, viewer, editor, element } from './toolLessonHelpers';
const p = (version: ToolExample = 'lines', options: Parameters<typeof toolRecipe>[1] = {}) =>
  toolRecipe('lines', { ...(version === 'lines' ? {} : { draft: version }), ...options });
type Action = { id: string; tool: string; before: ToolExample; after: ToolExample; title: TutorialText; description: TutorialText };
const actions: Action[] = [
  {
    id: 'trim',
    tool: 'trim-lines',
    before: 'lines',
    after: 'trimmed',
    title: lessonText('editorLines', 'trimTitle'),
    description: lessonText('editorLines', 'trimDescription'),
  },
  {
    id: 'empty',
    tool: 'empty-lines',
    before: 'trimmed',
    after: 'nonempty',
    title: lessonText('editorLines', 'emptyTitle'),
    description: lessonText('editorLines', 'emptyDescription'),
  },
  {
    id: 'duplicates',
    tool: 'dedupe-lines',
    before: 'nonempty',
    after: 'unique',
    title: lessonText('editorLines', 'duplicatesTitle'),
    description: lessonText('editorLines', 'duplicatesDescription'),
  },
  {
    id: 'sort',
    tool: 'sort-lines',
    before: 'unique',
    after: 'sorted',
    title: lessonText('editorLines', 'sortTitle'),
    description: lessonText('editorLines', 'sortDescription'),
  },
  {
    id: 'upper',
    tool: 'uppercase',
    before: 'sorted',
    after: 'upper',
    title: lessonText('editorLines', 'upperTitle'),
    description: lessonText('editorLines', 'upperDescription'),
  },
  {
    id: 'lower',
    tool: 'lowercase',
    before: 'upper',
    after: 'lower',
    title: lessonText('editorLines', 'lowerTitle'),
    description: lessonText('editorLines', 'lowerDescription'),
  },
];
export const TUTORIAL_EDITOR_LINES: TutorialChapter = {
  id: 'editor-lines',
  section: 'repo',
  title: lessonText('editorLines', 'editorLinesTitle'),
  description: lessonText('editorLines', 'editorLinesDescription'),
  question: lessonText('editorLines', 'editorLinesQuestion'),
  keywords: tutorialKeywords(lessonText('editorLines', 'editorLinesKeywords')),
  steps: [
    s('overview', lessonText('editorLines', 'overviewTitle'), lessonText('editorLines', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('editorLines', 'openTitle'), lessonText('editorLines', 'openDescription'), row(), { completion: element(`${viewer} ${editor}`) }),
    s('scope', lessonText('editorLines', 'scopeTitle'), lessonText('editorLines', 'scopeDescription'), editor, { prepare: p() }),
    ...actions.flatMap((action) => [
      s(action.id + '-purpose', action.title, action.description, editor, { prepare: p(action.before) }),
      s(action.id + '-menu', lessonText('editorLines', 'menuTitle'), lessonText('editorLines', 'menuDescription'), c('file-tools'), {
        prepare: p(action.before),
        completion: element(toolGroup('lines')),
      }),
      s(action.id + '-group', lessonText('editorLines', 'groupTitle'), lessonText('editorLines', 'groupDescription'), toolGroup('lines'), {
        prepare: p(action.before, { menu: true }),
        completion: element(tool(action.tool)),
      }),
      s(action.id + '-apply', action.title, lessonText('editorLines', 'applyDescription', { description: action.description }), tool(action.tool), {
        prepare: p(action.before, { group: 'lines' }),
        completion: toolValue(action.after),
      }),
    ]),
    s('result', lessonText('editorLines', 'resultTitle'), lessonText('editorLines', 'resultDescription'), '.file-viewer-title', { prepare: p('lower') }),
    s('save', lessonText('editorLines', 'saveTitle'), lessonText('editorLines', 'saveDescription'), c('save-file'), {
      prepare: p('lower'),
      completion: savedTool('lower'),
    }),
    s('close', lessonText('editorLines', 'closeTitle'), lessonText('editorLines', 'closeDescription'), c('close-file'), {
      prepare: toolRecipe('lower'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('editorLines', 'finishTitle'), lessonText('editorLines', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('lower') }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'README.md' })),
};
