import { parserFeedback } from './parserFeedback';
import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import {
  s,
  c,
  editor,
  element,
  tool,
  fileRow,
  structuredViewer as viewer,
  structuredRecipe as p,
  structuredValue as value,
  structuredSaved as saved,
  structuredMenu as menu,
  structuredFeedback as feedback,
} from './structuredToolLessonHelpers';
const path = 'config.json';
export const TUTORIAL_JSON_YAML: TutorialChapter = {
  id: 'json-yaml',
  section: 'repo',
  title: lessonText('jsonYaml', 'jsonYamlTitle'),
  description: lessonText('jsonYaml', 'jsonYamlDescription'),
  question: lessonText('jsonYaml', 'jsonYamlQuestion'),
  keywords: tutorialKeywords(lessonText('jsonYaml', 'jsonYamlKeywords')),
  steps: [
    s('tree', lessonText('jsonYaml', 'treeTitle'), lessonText('jsonYaml', 'treeDescription'), c('open-files')),
    s('open', lessonText('jsonYaml', 'openTitle'), lessonText('jsonYaml', 'openDescription'), fileRow(path), { completion: element(viewer(path)) }),
    s('source', lessonText('jsonYaml', 'sourceTitle'), lessonText('jsonYaml', 'sourceDescription'), editor, { prepare: p(path, 'base') }),
    ...menu('convert', path, 'base', 'json', 'json-yaml'),
    s('convert', lessonText('jsonYaml', 'convertTitle'), lessonText('jsonYaml', 'convertDescription'), tool('json-yaml'), {
      prepare: p(path, 'base', { group: 'json' }),
      completion: value('yaml-formatted'),
    }),
    s('indentation', lessonText('jsonYaml', 'indentationTitle'), lessonText('jsonYaml', 'indentationDescription'), editor, {
      prepare: p(path, 'base', { draft: 'yaml-formatted' }),
    }),
    s('extension', lessonText('jsonYaml', 'extensionTitle'), lessonText('jsonYaml', 'extensionDescription'), viewer(path) + ' .file-viewer-title', {
      prepare: p(path, 'base', { draft: 'yaml-formatted' }),
    }),
    s('save', lessonText('jsonYaml', 'saveTitle'), lessonText('jsonYaml', 'saveDescription'), c('save-file'), {
      prepare: p(path, 'base', { draft: 'yaml-formatted' }),
      completion: saved(path, 'yaml-formatted', 'base'),
    }),
    s('restore', lessonText('jsonYaml', 'restoreTitle'), lessonText('jsonYaml', 'restoreDescription'), editor, {
      prepare: p(path, 'yaml-formatted'),
      completion: value('base'),
    }),
    s('save-restored', lessonText('jsonYaml', 'saveRestoredTitle'), lessonText('jsonYaml', 'saveRestoredDescription'), c('save-file'), {
      prepare: p(path, 'yaml-formatted', { draft: 'base' }),
      completion: saved(path, 'base', 'base'),
    }),
    s('break-json', lessonText('jsonYaml', 'breakJsonTitle'), lessonText('jsonYaml', 'breakJsonDescription'), editor, {
      prepare: p(path, 'base'),
      completion: value('json-invalid'),
    }),
    ...menu('error', path, 'base', 'json', 'json-yaml', 'json-invalid'),
    s('error', lessonText('jsonYaml', 'errorTitle'), lessonText('jsonYaml', 'errorDescription'), tool('json-yaml'), {
      prepare: p(path, 'base', { draft: 'json-invalid', group: 'json' }),
      completion: feedback('json-yaml', parserFeedback.invalidJson, true, 'json-invalid'),
    }),
    s('repair', lessonText('jsonYaml', 'repairTitle'), lessonText('jsonYaml', 'repairDescription'), editor, {
      prepare: p(path, 'base', { draft: 'json-invalid' }),
      completion: value('base'),
    }),
    s('close', lessonText('jsonYaml', 'closeTitle'), lessonText('jsonYaml', 'closeDescription'), c('close-file'), {
      prepare: p(path, 'base'),
      completion: { kind: 'absent', selector: viewer(path) },
    }),
    s('finish', lessonText('jsonYaml', 'finishTitle'), lessonText('jsonYaml', 'finishDescription'), c('open-files'), { prepare: {} }),
  ],
};
