import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import type { TextFileEncodingDto } from '../ipc/contracts/git';
import { encodingStep as s, toolRecipe, toolContent, savedTool, tool, toolGroup, c, row, viewer, editor, element } from './toolLessonHelpers';
const p = (encoding: TextFileEncodingDto = 'utf8', options: Parameters<typeof toolRecipe>[1] = {}) => toolRecipe('encoding', { encoding, ...options });
export const TUTORIAL_EDITOR_ENCODING: TutorialChapter = {
  id: 'editor-encoding',
  section: 'repo',
  title: lessonText('editorEncoding', 'editorEncodingTitle'),
  description: lessonText('editorEncoding', 'editorEncodingDescription'),
  question: lessonText('editorEncoding', 'editorEncodingQuestion'),
  keywords: tutorialKeywords(lessonText('editorEncoding', 'editorEncodingKeywords')),
  steps: [
    s('overview', lessonText('editorEncoding', 'overviewTitle'), lessonText('editorEncoding', 'overviewDescription'), row(), { continue: false }),
    s('open', lessonText('editorEncoding', 'openTitle'), lessonText('editorEncoding', 'openDescription'), row(), {
      completion: element(`${viewer} ${editor}`),
    }),
    s('status', lessonText('editorEncoding', 'statusTitle'), lessonText('editorEncoding', 'statusDescription'), '.working-file-viewer__status', {
      prepare: p(),
    }),
    s('scope', lessonText('editorEncoding', 'scopeTitle'), lessonText('editorEncoding', 'scopeDescription'), c('file-tools'), { prepare: p() }),
    s('bom-purpose', lessonText('editorEncoding', 'bomPurposeTitle'), lessonText('editorEncoding', 'bomPurposeDescription'), c('file-tools'), {
      prepare: p('utf8'),
    }),
    s('bom-menu', lessonText('editorEncoding', 'bomMenuTitle'), lessonText('editorEncoding', 'bomMenuDescription'), c('file-tools'), {
      prepare: p('utf8'),
      completion: element(toolGroup('encoding')),
    }),
    s('bom-group', lessonText('editorEncoding', 'bomGroupTitle'), lessonText('editorEncoding', 'bomGroupDescription'), toolGroup('encoding'), {
      prepare: p('utf8', { menu: true }),
      completion: element(tool('utf8-bom')),
    }),
    s('bom-choose', lessonText('editorEncoding', 'bomChooseTitle'), lessonText('editorEncoding', 'bomChooseDescription'), tool('utf8-bom'), {
      prepare: p('utf8', { group: 'encoding' }),
      completion: element(`${viewer}[data-encoding="utf8-bom"][data-dirty="true"]`),
    }),
    s('bom-draft', lessonText('editorEncoding', 'bomDraftTitle'), lessonText('editorEncoding', 'bomDraftDescription'), '.working-file-viewer__status', {
      prepare: p('utf8', { choose: 'utf8-bom' }),
    }),
    s('bom-save', lessonText('editorEncoding', 'bomSaveTitle'), lessonText('editorEncoding', 'bomSaveDescription'), c('save-file'), {
      prepare: p('utf8', { choose: 'utf8-bom' }),
      completion: savedTool('encoding', 'utf8-bom', 'lf'),
    }),
    s('bom-saved', lessonText('editorEncoding', 'bomSavedTitle'), lessonText('editorEncoding', 'bomSavedDescription'), '.working-file-viewer__status', {
      prepare: p('utf8-bom'),
    }),
    s('close-bom', lessonText('editorEncoding', 'closeBomTitle'), lessonText('editorEncoding', 'closeBomDescription'), c('close-file'), {
      prepare: p('utf8-bom'),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('reopen-bom', lessonText('editorEncoding', 'reopenBomTitle'), lessonText('editorEncoding', 'reopenBomDescription'), row(), {
      prepare: { edits: [{ path: 'README.md', content: toolContent('encoding'), encoding: 'utf8-bom' }] },
      completion: element(`${viewer}[data-encoding="utf8-bom"] ${editor}`),
    }),
    s('latin-purpose', lessonText('editorEncoding', 'latinPurposeTitle'), lessonText('editorEncoding', 'latinPurposeDescription'), c('file-tools'), {
      prepare: p('utf8-bom'),
    }),
    s('latin-menu', lessonText('editorEncoding', 'latinMenuTitle'), lessonText('editorEncoding', 'latinMenuDescription'), c('file-tools'), {
      prepare: p('utf8-bom'),
      completion: element(toolGroup('encoding')),
    }),
    s('latin-group', lessonText('editorEncoding', 'latinGroupTitle'), lessonText('editorEncoding', 'latinGroupDescription'), toolGroup('encoding'), {
      prepare: p('utf8-bom', { menu: true }),
      completion: element(tool('latin1')),
    }),
    s('latin-choose', lessonText('editorEncoding', 'latinChooseTitle'), lessonText('editorEncoding', 'latinChooseDescription'), tool('latin1'), {
      prepare: p('utf8-bom', { group: 'encoding' }),
      completion: element(`${viewer}[data-encoding="latin1"][data-dirty="true"]`),
    }),
    s('latin-draft', lessonText('editorEncoding', 'latinDraftTitle'), lessonText('editorEncoding', 'latinDraftDescription'), '.working-file-viewer__status', {
      prepare: p('utf8-bom', { choose: 'latin1' }),
    }),
    s('latin-save', lessonText('editorEncoding', 'latinSaveTitle'), lessonText('editorEncoding', 'latinSaveDescription'), c('save-file'), {
      prepare: p('utf8-bom', { choose: 'latin1' }),
      completion: savedTool('encoding', 'latin1', 'lf'),
    }),
    s('latin-saved', lessonText('editorEncoding', 'latinSavedTitle'), lessonText('editorEncoding', 'latinSavedDescription'), '.working-file-viewer__status', {
      prepare: p('latin1'),
    }),
    s('utf8-purpose', lessonText('editorEncoding', 'utf8PurposeTitle'), lessonText('editorEncoding', 'utf8PurposeDescription'), c('file-tools'), {
      prepare: p('latin1'),
    }),
    s('utf8-menu', lessonText('editorEncoding', 'utf8MenuTitle'), lessonText('editorEncoding', 'utf8MenuDescription'), c('file-tools'), {
      prepare: p('latin1'),
      completion: element(toolGroup('encoding')),
    }),
    s('utf8-group', lessonText('editorEncoding', 'utf8GroupTitle'), lessonText('editorEncoding', 'utf8GroupDescription'), toolGroup('encoding'), {
      prepare: p('latin1', { menu: true }),
      completion: element(tool('utf8')),
    }),
    s('utf8-choose', lessonText('editorEncoding', 'utf8ChooseTitle'), lessonText('editorEncoding', 'utf8ChooseDescription'), tool('utf8'), {
      prepare: p('latin1', { group: 'encoding' }),
      completion: element(`${viewer}[data-encoding="utf8"][data-dirty="true"]`),
    }),
    s('utf8-draft', lessonText('editorEncoding', 'utf8DraftTitle'), lessonText('editorEncoding', 'utf8DraftDescription'), '.working-file-viewer__status', {
      prepare: p('latin1', { choose: 'utf8' }),
    }),
    s('utf8-save', lessonText('editorEncoding', 'utf8SaveTitle'), lessonText('editorEncoding', 'utf8SaveDescription'), c('save-file'), {
      prepare: p('latin1', { choose: 'utf8' }),
      completion: savedTool('encoding', 'utf8', 'lf'),
    }),
    s('utf8-saved', lessonText('editorEncoding', 'utf8SavedTitle'), lessonText('editorEncoding', 'utf8SavedDescription'), '.working-file-viewer__status', {
      prepare: p('utf8'),
    }),
    s('close', lessonText('editorEncoding', 'closeTitle'), lessonText('editorEncoding', 'closeDescription'), c('close-file'), {
      prepare: p(),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('editorEncoding', 'finishTitle'), lessonText('editorEncoding', 'finishDescription'), c('open-files'), {}),
  ].flatMap(withTextViewSteps({ open: 'README.md', 'reopen-bom': 'README.md' })),
};
