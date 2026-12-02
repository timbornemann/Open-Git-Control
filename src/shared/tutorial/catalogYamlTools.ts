import { parserFeedback } from './parserFeedback';
import { expectedUiText } from './expectedUiText';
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
export const TUTORIAL_YAML_TOOLS: TutorialChapter = {
  id: 'yaml-tools',
  section: 'repo',
  title: lessonText('yamlTools', 'yamlToolsTitle'),
  description: lessonText('yamlTools', 'yamlToolsDescription'),
  question: lessonText('yamlTools', 'yamlToolsQuestion'),
  keywords: tutorialKeywords(lessonText('yamlTools', 'yamlToolsKeywords')),
  steps: [
    s('tree', lessonText('yamlTools', 'treeTitle'), lessonText('yamlTools', 'treeDescription'), c('open-files')),
    s('open', lessonText('yamlTools', 'openTitle'), lessonText('yamlTools', 'openDescription'), fileRow(path), {
      completion: element(viewer(path)),
    }),
    s('structure', lessonText('yamlTools', 'structureTitle'), lessonText('yamlTools', 'structureDescription'), editor, { prepare: p(path, 'yaml-base') }),
    ...menu('format', path, 'yaml-base', 'yaml', 'yaml-format'),
    s('format', lessonText('yamlTools', 'formatTitle'), lessonText('yamlTools', 'formatDescription'), tool('yaml-format'), {
      prepare: p(path, 'yaml-base', { group: 'yaml' }),
      completion: value('yaml-formatted'),
    }),
    s('draft', lessonText('yamlTools', 'draftTitle'), lessonText('yamlTools', 'draftDescription'), editor, {
      prepare: p(path, 'yaml-base', { draft: 'yaml-formatted' }),
    }),
    s('save', lessonText('yamlTools', 'saveTitle'), lessonText('yamlTools', 'saveDescription'), c('save-file'), {
      prepare: p(path, 'yaml-base', { draft: 'yaml-formatted' }),
      completion: saved(path, 'yaml-formatted', 'yaml-base'),
    }),
    ...menu('valid', path, 'yaml-formatted', 'yaml', 'yaml-validate'),
    s('validate', lessonText('yamlTools', 'validateTitle'), lessonText('yamlTools', 'validateDescription'), tool('yaml-validate'), {
      prepare: p(path, 'yaml-formatted', { group: 'yaml' }),
      completion: feedback('yaml-validate', expectedUiText('ui', 'workingDirectoryFileTools.yamlIsValid'), false, 'yaml-formatted'),
    }),
    s('invalid-purpose', lessonText('yamlTools', 'invalidPurposeTitle'), lessonText('yamlTools', 'invalidPurposeDescription'), editor, {
      prepare: p(path, 'yaml-formatted'),
    }),
    s('duplicate', lessonText('yamlTools', 'duplicateTitle'), lessonText('yamlTools', 'duplicateDescription'), editor, {
      prepare: p(path, 'yaml-formatted'),
      completion: value('yaml-invalid'),
    }),
    ...menu('invalid', path, 'yaml-formatted', 'yaml', 'yaml-validate', 'yaml-invalid'),
    s('validate-invalid', lessonText('yamlTools', 'validateInvalidTitle'), lessonText('yamlTools', 'validateInvalidDescription'), tool('yaml-validate'), {
      prepare: p(path, 'yaml-formatted', { draft: 'yaml-invalid', group: 'yaml' }),
      completion: feedback('yaml-validate', parserFeedback.invalidYaml, true, 'yaml-invalid'),
    }),
    ...menu('format-error', path, 'yaml-formatted', 'yaml', 'yaml-format', 'yaml-invalid'),
    s('format-invalid', lessonText('yamlTools', 'formatInvalidTitle'), lessonText('yamlTools', 'formatInvalidDescription'), tool('yaml-format'), {
      prepare: p(path, 'yaml-formatted', { draft: 'yaml-invalid', group: 'yaml' }),
      completion: feedback('yaml-format', parserFeedback.invalidYaml, true, 'yaml-invalid'),
    }),
    s('repair', lessonText('yamlTools', 'repairTitle'), lessonText('yamlTools', 'repairDescription'), editor, {
      prepare: p(path, 'yaml-formatted', { draft: 'yaml-invalid' }),
      completion: value('yaml-formatted'),
    }),
    ...menu('retry', path, 'yaml-formatted', 'yaml', 'yaml-validate'),
    s('revalidate', lessonText('yamlTools', 'revalidateTitle'), lessonText('yamlTools', 'revalidateDescription'), tool('yaml-validate'), {
      prepare: p(path, 'yaml-formatted', { group: 'yaml' }),
      completion: feedback('yaml-validate', expectedUiText('ui', 'workingDirectoryFileTools.yamlIsValid'), false, 'yaml-formatted'),
    }),
    s('close', lessonText('yamlTools', 'closeTitle'), lessonText('yamlTools', 'closeDescription'), c('close-file'), {
      prepare: p(path, 'yaml-formatted'),
      completion: { kind: 'absent', selector: viewer(path) },
    }),
    s('finish', lessonText('yamlTools', 'finishTitle'), lessonText('yamlTools', 'finishDescription'), c('open-files'), { prepare: {} }),
  ],
};
