import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { encodingStep as s, toolRecipe, toolContent, savedTool, tool, toolGroup, c, row, viewer, editor, element } from './toolLessonHelpers';
const p = (options: Parameters<typeof toolRecipe>[1] = {}) => toolRecipe('encoding', options);
const crlf = (options: Parameters<typeof toolRecipe>[1] = {}) => toolRecipe('encoding-crlf', options);
export const TUTORIAL_EDITOR_LINE_ENDINGS: TutorialChapter = {
  id: 'editor-line-endings',
  section: 'repo',
  title: lessonText('editorLineEndings', 'editorLineEndingsTitle'),
  description: lessonText('editorLineEndings', 'editorLineEndingsDescription'),
  question: lessonText('editorLineEndings', 'editorLineEndingsQuestion'),
  keywords: tutorialKeywords(lessonText('editorLineEndings', 'editorLineEndingsKeywords')),
  steps: [
    s('overview', lessonText('editorLineEndings', 'overviewTitle'), lessonText('editorLineEndings', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('editorLineEndings', 'openTitle'), lessonText('editorLineEndings', 'openDescription'), row(), {
      completion: element(`${viewer} ${editor}`),
    }),
    s('status', lessonText('editorLineEndings', 'statusTitle'), lessonText('editorLineEndings', 'statusDescription'), '.working-file-viewer__status', {
      prepare: p(),
    }),
    s('crlf-menu', lessonText('editorLineEndings', 'crlfMenuTitle'), lessonText('editorLineEndings', 'crlfMenuDescription'), c('file-tools'), {
      prepare: p(),
      completion: element(toolGroup('encoding')),
    }),
    s('crlf-group', lessonText('editorLineEndings', 'crlfGroupTitle'), lessonText('editorLineEndings', 'crlfGroupDescription'), toolGroup('encoding'), {
      prepare: p({ menu: true }),
      completion: element(tool('crlf')),
    }),
    s('crlf-choose', lessonText('editorLineEndings', 'crlfChooseTitle'), lessonText('editorLineEndings', 'crlfChooseDescription'), tool('crlf'), {
      prepare: p({ group: 'encoding' }),
      completion: element(`${viewer}[data-line-ending="crlf"][data-dirty="true"]`),
    }),
    s(
      'crlf-draft',
      lessonText('editorLineEndings', 'crlfDraftTitle'),
      lessonText('editorLineEndings', 'crlfDraftDescription'),
      '.working-file-viewer__status',
      { prepare: p({ choose: 'crlf' }) },
    ),
    s('crlf-save', lessonText('editorLineEndings', 'crlfSaveTitle'), lessonText('editorLineEndings', 'crlfSaveDescription'), c('save-file'), {
      prepare: p({ choose: 'crlf' }),
      completion: savedTool('encoding-crlf', 'utf8', 'crlf'),
    }),
    s('close-crlf', lessonText('editorLineEndings', 'closeCrlfTitle'), lessonText('editorLineEndings', 'closeCrlfDescription'), c('close-file'), {
      prepare: crlf(),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('reopen-crlf', lessonText('editorLineEndings', 'reopenCrlfTitle'), lessonText('editorLineEndings', 'reopenCrlfDescription'), row(), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('encoding-crlf') }] },
      completion: element(`${viewer}[data-line-ending="crlf"] ${editor}`),
    }),
    s('lf-purpose', lessonText('editorLineEndings', 'lfPurposeTitle'), lessonText('editorLineEndings', 'lfPurposeDescription'), c('file-tools'), {
      prepare: crlf(),
    }),
    s('lf-menu', lessonText('editorLineEndings', 'lfMenuTitle'), lessonText('editorLineEndings', 'lfMenuDescription'), c('file-tools'), {
      prepare: crlf(),
      completion: element(toolGroup('encoding')),
    }),
    s('lf-group', lessonText('editorLineEndings', 'lfGroupTitle'), lessonText('editorLineEndings', 'lfGroupDescription'), toolGroup('encoding'), {
      prepare: crlf({ menu: true }),
      completion: element(tool('lf')),
    }),
    s('lf-choose', lessonText('editorLineEndings', 'lfChooseTitle'), lessonText('editorLineEndings', 'lfChooseDescription'), tool('lf'), {
      prepare: crlf({ group: 'encoding' }),
      completion: element(`${viewer}[data-line-ending="lf"][data-dirty="true"]`),
    }),
    s('lf-save', lessonText('editorLineEndings', 'lfSaveTitle'), lessonText('editorLineEndings', 'lfSaveDescription'), c('save-file'), {
      prepare: crlf({ choose: 'lf' }),
      completion: { kind: 'all', conditions: [savedTool('encoding', 'utf8', 'lf'), { kind: 'working-tree', staged: [], unstaged: [], untracked: [] }] },
    }),
    s(
      'whitespace-purpose',
      lessonText('editorLineEndings', 'whitespacePurposeTitle'),
      lessonText('editorLineEndings', 'whitespacePurposeDescription'),
      c('file-tools'),
      { prepare: p() },
    ),
    s(
      'whitespace-menu',
      lessonText('editorLineEndings', 'whitespaceMenuTitle'),
      lessonText('editorLineEndings', 'whitespaceMenuDescription'),
      c('file-tools'),
      { prepare: p(), completion: element(toolGroup('encoding')) },
    ),
    s(
      'whitespace-group',
      lessonText('editorLineEndings', 'whitespaceGroupTitle'),
      lessonText('editorLineEndings', 'whitespaceGroupDescription'),
      toolGroup('encoding'),
      { prepare: p({ menu: true }), completion: element(tool('whitespace')) },
    ),
    s(
      'show-whitespace',
      lessonText('editorLineEndings', 'showWhitespaceTitle'),
      lessonText('editorLineEndings', 'showWhitespaceDescription'),
      tool('whitespace'),
      { prepare: p({ group: 'encoding' }), completion: element(`${viewer}[data-whitespace="true"][data-dirty="false"]`) },
    ),
    s('whitespace-result', lessonText('editorLineEndings', 'whitespaceResultTitle'), lessonText('editorLineEndings', 'whitespaceResultDescription'), editor, {
      prepare: p({ whitespace: true }),
    }),
    s('hide-menu', lessonText('editorLineEndings', 'hideMenuTitle'), lessonText('editorLineEndings', 'hideMenuDescription'), c('file-tools'), {
      prepare: p({ whitespace: true }),
      completion: element(toolGroup('encoding')),
    }),
    s('hide-group', lessonText('editorLineEndings', 'hideGroupTitle'), lessonText('editorLineEndings', 'hideGroupDescription'), toolGroup('encoding'), {
      prepare: p({ whitespace: true, menu: true }),
      completion: element(tool('whitespace')),
    }),
    s(
      'hide-whitespace',
      lessonText('editorLineEndings', 'hideWhitespaceTitle'),
      lessonText('editorLineEndings', 'hideWhitespaceDescription'),
      tool('whitespace'),
      { prepare: p({ whitespace: true, group: 'encoding' }), completion: element(`${viewer}[data-whitespace="false"][data-dirty="false"]`) },
    ),
    s('close', lessonText('editorLineEndings', 'closeTitle'), lessonText('editorLineEndings', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('editorLineEndings', 'finishTitle'), lessonText('editorLineEndings', 'finishDescription'), c('open-files'), {}),
  ].flatMap(withTextViewSteps({ open: 'README.md', 'reopen-crlf': 'README.md' })),
};
