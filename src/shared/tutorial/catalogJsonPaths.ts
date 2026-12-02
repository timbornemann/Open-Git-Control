import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  jsonStep as s,
  jsonRecipe as p,
  jsonRow,
  jsonViewer,
  jsonSelection,
  jsonSelectionRule,
  jsonCopied,
  c,
  editor,
  tool,
  toolGroup,
  element,
} from './structuredLessonHelpers';
const name = jsonSelection(15, 18),
  active = jsonSelection(46, 50),
  root = jsonSelection(0, 0);
export const TUTORIAL_JSON_PATHS: TutorialChapter = {
  id: 'json-paths',
  section: 'repo',
  title: lessonText('jsonPaths', 'jsonPathsTitle'),
  description: lessonText('jsonPaths', 'jsonPathsDescription'),
  question: lessonText('jsonPaths', 'jsonPathsQuestion'),
  keywords: tutorialKeywords(lessonText('jsonPaths', 'jsonPathsKeywords')),
  steps: [
    s('overview', lessonText('jsonPaths', 'overviewTitle'), lessonText('jsonPaths', 'overviewDescription'), jsonRow, { continue: false }),
    s('open', lessonText('jsonPaths', 'openTitle'), lessonText('jsonPaths', 'openDescription'), jsonRow, { completion: element(`${jsonViewer} ${editor}`) }),
    s('select-name', lessonText('jsonPaths', 'selectNameTitle'), lessonText('jsonPaths', 'selectNameDescription'), editor, {
      prepare: p(),
      completion: jsonSelectionRule(15, 18),
    }),
    s('name-menu', lessonText('jsonPaths', 'nameMenuTitle'), lessonText('jsonPaths', 'nameMenuDescription'), c('file-tools'), {
      prepare: p('base', { selection: name }),
      completion: element(toolGroup('json')),
    }),
    s('name-group', lessonText('jsonPaths', 'nameGroupTitle'), lessonText('jsonPaths', 'nameGroupDescription'), toolGroup('json'), {
      prepare: p('base', { selection: name, menu: true }),
      completion: element(tool('json-path')),
    }),
    s('copy-name', lessonText('jsonPaths', 'copyNameTitle'), lessonText('jsonPaths', 'copyNameDescription'), tool('json-path'), {
      prepare: p('base', { selection: name, group: true }),
      completion: jsonCopied('$.name'),
    }),
    s('name-result', lessonText('jsonPaths', 'nameResultTitle'), lessonText('jsonPaths', 'nameResultDescription'), editor, {
      prepare: p('base', { selection: name }),
    }),
    s('select-active', lessonText('jsonPaths', 'selectActiveTitle'), lessonText('jsonPaths', 'selectActiveDescription'), editor, {
      prepare: p(),
      completion: jsonSelectionRule(46, 50),
    }),
    s('active-menu', lessonText('jsonPaths', 'activeMenuTitle'), lessonText('jsonPaths', 'activeMenuDescription'), c('file-tools'), {
      prepare: p('base', { selection: active }),
      completion: element(toolGroup('json')),
    }),
    s('active-group', lessonText('jsonPaths', 'activeGroupTitle'), lessonText('jsonPaths', 'activeGroupDescription'), toolGroup('json'), {
      prepare: p('base', { selection: active, menu: true }),
      completion: element(tool('json-path')),
    }),
    s('copy-active', lessonText('jsonPaths', 'copyActiveTitle'), lessonText('jsonPaths', 'copyActiveDescription'), tool('json-path'), {
      prepare: p('base', { selection: active, group: true }),
      completion: jsonCopied('$.items[0].active'),
    }),
    s('array-result', lessonText('jsonPaths', 'arrayResultTitle'), lessonText('jsonPaths', 'arrayResultDescription'), editor, {
      prepare: p('base', { selection: active }),
    }),
    s('root-purpose', lessonText('jsonPaths', 'rootPurposeTitle'), lessonText('jsonPaths', 'rootPurposeDescription'), editor, {
      prepare: p('base', { selection: active }),
    }),
    s('root-cursor', lessonText('jsonPaths', 'rootCursorTitle'), lessonText('jsonPaths', 'rootCursorDescription'), editor, {
      prepare: p('base', { selection: active }),
      completion: jsonSelectionRule(0, 0),
    }),
    s('root-menu', lessonText('jsonPaths', 'rootMenuTitle'), lessonText('jsonPaths', 'rootMenuDescription'), c('file-tools'), {
      prepare: p('base', { selection: root }),
      completion: element(toolGroup('json')),
    }),
    s('root-group', lessonText('jsonPaths', 'rootGroupTitle'), lessonText('jsonPaths', 'rootGroupDescription'), toolGroup('json'), {
      prepare: p('base', { selection: root, menu: true }),
      completion: element(tool('json-path')),
    }),
    s('copy-root', lessonText('jsonPaths', 'copyRootTitle'), lessonText('jsonPaths', 'copyRootDescription'), tool('json-path'), {
      prepare: p('base', { selection: root, group: true }),
      completion: jsonCopied('$'),
    }),
    s('close', lessonText('jsonPaths', 'closeTitle'), lessonText('jsonPaths', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: jsonViewer },
    }),
    s('finish', lessonText('jsonPaths', 'finishTitle'), lessonText('jsonPaths', 'finishDescription'), c('open-files')),
  ],
};
