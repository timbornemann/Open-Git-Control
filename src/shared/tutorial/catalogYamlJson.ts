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
const path = 'config.yaml';
export const TUTORIAL_YAML_JSON: TutorialChapter = {
  id: 'yaml-json',
  section: 'repo',
  title: lessonText('yamlJson', 'yamlJsonTitle'),
  description: lessonText('yamlJson', 'yamlJsonDescription'),
  question: lessonText('yamlJson', 'yamlJsonQuestion'),
  keywords: tutorialKeywords(lessonText('yamlJson', 'yamlJsonKeywords')),
  steps: [
    s('tree', lessonText('yamlJson', 'treeTitle'), lessonText('yamlJson', 'treeDescription'), c('open-files')),
    s('open', lessonText('yamlJson', 'openTitle'), lessonText('yamlJson', 'openDescription'), fileRow(path), { completion: element(viewer(path)) }),
    ...menu('convert', path, 'yaml-base', 'yaml', 'yaml-json'),
    s('convert', lessonText('yamlJson', 'convertTitle'), lessonText('yamlJson', 'convertDescription'), tool('yaml-json'), {
      prepare: p(path, 'yaml-base', { group: 'yaml' }),
      completion: value('formatted'),
    }),
    s('types', lessonText('yamlJson', 'typesTitle'), lessonText('yamlJson', 'typesDescription'), editor, {
      prepare: p(path, 'yaml-base', { draft: 'formatted' }),
    }),
    s('extension', lessonText('yamlJson', 'extensionTitle'), lessonText('yamlJson', 'extensionDescription'), viewer(path) + ' .file-viewer-title', {
      prepare: p(path, 'yaml-base', { draft: 'formatted' }),
    }),
    s('save', lessonText('yamlJson', 'saveTitle'), lessonText('yamlJson', 'saveDescription'), c('save-file'), {
      prepare: p(path, 'yaml-base', { draft: 'formatted' }),
      completion: saved(path, 'formatted', 'yaml-base'),
    }),
    s('duplicate', lessonText('yamlJson', 'duplicateTitle'), lessonText('yamlJson', 'duplicateDescription'), editor, {
      prepare: p(path, 'formatted'),
      completion: value('yaml-invalid'),
    }),
    ...menu('error', path, 'formatted', 'yaml', 'yaml-json', 'yaml-invalid'),
    s('error', lessonText('yamlJson', 'errorTitle'), lessonText('yamlJson', 'errorDescription'), tool('yaml-json'), {
      prepare: p(path, 'formatted', { draft: 'yaml-invalid', group: 'yaml' }),
      completion: feedback('yaml-json', parserFeedback.invalidYaml, true, 'yaml-invalid'),
    }),
    s('repair', lessonText('yamlJson', 'repairTitle'), lessonText('yamlJson', 'repairDescription'), editor, {
      prepare: p(path, 'formatted', { draft: 'yaml-invalid' }),
      completion: value('formatted'),
    }),
    s('close', lessonText('yamlJson', 'closeTitle'), lessonText('yamlJson', 'closeDescription'), c('close-file'), {
      prepare: p(path, 'formatted'),
      completion: { kind: 'absent', selector: viewer(path) },
    }),
    s('finish', lessonText('yamlJson', 'finishTitle'), lessonText('yamlJson', 'finishDescription'), c('open-files'), { prepare: {} }),
  ],
};
