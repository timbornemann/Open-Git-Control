import { forTutorialLanguages } from './types';
import { nativeText } from '../nativeTranslation';
import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter, TutorialText, ToolExample } from './types';
import { BASE64_DECODE_ERROR, URL_DECODE_ERROR } from '../fileCodecMessages';
import {
  codecStep as s,
  textRecipe,
  toolValue,
  toolContent,
  textSaved,
  unchangedError,
  tool,
  toolGroup,
  c,
  row,
  viewer,
  editor,
  element,
} from './textLessonHelpers';
const p = (saved: ToolExample = 'codec-base', options: Parameters<typeof textRecipe>[1] = {}) => textRecipe(saved, options);
const save = (version: ToolExample) => textSaved(version, 'codec-base');
type Operation = { id: string; before: ToolExample; after: ToolExample; title: TutorialText; description: TutorialText };
const operations: Operation[] = [
  {
    id: 'base64-encode',
    before: 'codec-base',
    after: 'codec-base64',
    title: lessonText('codecsDocument', 'base64EncodeTitle'),
    description: lessonText('codecsDocument', 'base64EncodeDescription'),
  },
  {
    id: 'base64-decode',
    before: 'codec-base64',
    after: 'codec-base',
    title: lessonText('codecsDocument', 'base64DecodeTitle'),
    description: lessonText('codecsDocument', 'base64DecodeDescription'),
  },
  {
    id: 'url-encode',
    before: 'codec-base',
    after: 'codec-url',
    title: lessonText('codecsDocument', 'urlEncodeTitle'),
    description: lessonText('codecsDocument', 'urlEncodeDescription'),
  },
  {
    id: 'url-decode',
    before: 'codec-url',
    after: 'codec-base',
    title: lessonText('codecsDocument', 'urlDecodeTitle'),
    description: lessonText('codecsDocument', 'urlDecodeDescription'),
  },
];
function operationSteps(operation: Operation) {
  return [
    s(operation.id + '-purpose', operation.title, operation.description, editor, { prepare: p(operation.before) }),
    s(operation.id + '-menu', lessonText('codecsDocument', 'menuTitle'), lessonText('codecsDocument', 'menuDescription'), c('file-tools'), {
      prepare: p(operation.before),
      completion: element(toolGroup('codecs')),
    }),
    s(operation.id + '-group', lessonText('codecsDocument', 'groupTitle'), lessonText('codecsDocument', 'groupDescription'), toolGroup('codecs'), {
      prepare: p(operation.before, { menu: true }),
      completion: element(tool(operation.id)),
    }),
    s(operation.id + '-apply', operation.title, lessonText('codecsDocument', 'applyDescription', { description: operation.description }), tool(operation.id), {
      prepare: p(operation.before, { group: 'codecs' }),
      completion: toolValue(operation.after),
    }),
    s(operation.id + '-result', lessonText('codecsDocument', 'resultTitle'), lessonText('codecsDocument', 'resultDescription'), editor, {
      prepare: p(operation.before, { draft: operation.after }),
    }),
    s(operation.id + '-save', lessonText('codecsDocument', 'saveTitle'), lessonText('codecsDocument', 'saveDescription'), c('save-file'), {
      prepare: p(operation.before, { draft: operation.after }),
      completion: save(operation.after),
    }),
  ];
}
function errorSteps(id: string, invalid: ToolExample, toolId: string, message: TutorialText) {
  return [
    s(id + '-purpose', lessonText('codecsDocument', 'purposeTitle'), lessonText('codecsDocument', 'purposeDescription'), editor, { prepare: p() }),
    s(
      id + '-type',
      lessonText('codecsDocument', 'typeTitle'),
      invalid === 'invalid-base64'
        ? lessonText('codecsDocument', 'typeDescriptionVariantInvalidInvalidBase64')
        : lessonText('codecsDocument', 'typeDescriptionVariantOther'),
      editor,
      { prepare: p(), completion: toolValue(invalid) },
    ),
    s(id + '-menu', lessonText('codecsDocument', 'menuTitle'), lessonText('codecsDocument', 'menuDescriptionClickTools'), c('file-tools'), {
      prepare: p('codec-base', { draft: invalid }),
      completion: element(toolGroup('codecs')),
    }),
    s(
      id + '-group',
      lessonText('codecsDocument', 'groupTitle'),
      lessonText('codecsDocument', 'groupDescriptionClickTheCodecGroupTheInvalidInput'),
      toolGroup('codecs'),
      { prepare: p('codec-base', { draft: invalid, menu: true }), completion: element(tool(toolId)) },
    ),
    s(id + '-try', lessonText('codecsDocument', 'tryTitle'), lessonText('codecsDocument', 'tryDescription'), tool(toolId), {
      prepare: p('codec-base', { draft: invalid, group: 'codecs' }),
      completion: unchangedError(invalid, toolId, message),
    }),
    s(id + '-repair', lessonText('codecsDocument', 'repairTitle'), lessonText('codecsDocument', 'repairDescription'), editor, {
      prepare: p('codec-base', { draft: invalid }),
      completion: { kind: 'all', conditions: [toolValue('codec-base'), element(`${viewer}[data-dirty="false"]`)] },
    }),
  ];
}
export const TUTORIAL_CODECS_DOCUMENT: TutorialChapter = {
  id: 'codecs-document',
  section: 'repo',
  title: lessonText('codecsDocument', 'codecsDocumentTitle'),
  description: lessonText('codecsDocument', 'codecsDocumentDescription'),
  question: lessonText('codecsDocument', 'codecsDocumentQuestion'),
  keywords: tutorialKeywords(lessonText('codecsDocument', 'codecsDocumentKeywords')),
  steps: [
    s('overview', lessonText('codecsDocument', 'overviewTitle'), lessonText('codecsDocument', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('codecsDocument', 'openTitle'), lessonText('codecsDocument', 'openDescription'), row(), {
      completion: element(`${viewer} ${editor}`),
    }),
    s('scope', lessonText('codecsDocument', 'scopeTitle'), lessonText('codecsDocument', 'scopeDescription'), editor, { prepare: p() }),
    ...operations.flatMap(operationSteps),
    ...errorSteps(
      'bad-base64',
      'invalid-base64',
      'base64-decode',
      forTutorialLanguages((language) => nativeText(language, BASE64_DECODE_ERROR)),
    ),
    ...errorSteps(
      'bad-url',
      'invalid-url',
      'url-decode',
      forTutorialLanguages((language) => nativeText(language, URL_DECODE_ERROR)),
    ),
    s('close', lessonText('codecsDocument', 'closeTitle'), lessonText('codecsDocument', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('codecsDocument', 'finishTitle'), lessonText('codecsDocument', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('codec-base') }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'README.md' })),
};
