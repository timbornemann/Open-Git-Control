import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { formatStep as s, formatRecipe as recipe, formatViewer, formatValue, formatSaved, c, row, tab, editor, element } from './formatLessonHelpers';
const p = (options: Parameters<typeof recipe>[1] = {}) => recipe('html', options);
const viewer = formatViewer('html');
export const TUTORIAL_FILES_HTML: TutorialChapter = {
  id: 'formats-html',
  section: 'repo',
  title: lessonText('filesHtml', 'formatsHtmlTitle'),
  description: lessonText('filesHtml', 'formatsHtmlDescription'),
  question: lessonText('filesHtml', 'formatsHtmlQuestion'),
  keywords: tutorialKeywords(lessonText('filesHtml', 'formatsHtmlKeywords')),
  steps: [
    s('overview', lessonText('filesHtml', 'overviewTitle'), lessonText('filesHtml', 'overviewDescription'), row('site'), { continue: false }),
    s('expand', lessonText('filesHtml', 'expandTitle'), lessonText('filesHtml', 'expandDescription'), row('site'), {
      completion: element(row('site/index.html')),
    }),
    s('open', lessonText('filesHtml', 'openTitle'), lessonText('filesHtml', 'openDescription'), row('site/index.html'), {
      prepare: { click: [row('site')] },
      completion: element(`${viewer}[data-tab="text"] ${editor}`),
    }),
    s('source', lessonText('filesHtml', 'sourceTitle'), lessonText('filesHtml', 'sourceDescription'), editor, { prepare: p() }),
    s('assets', lessonText('filesHtml', 'assetsTitle'), lessonText('filesHtml', 'assetsDescription'), editor, { prepare: p() }),
    s('preview-purpose', lessonText('filesHtml', 'previewPurposeTitle'), lessonText('filesHtml', 'previewPurposeDescription'), tab('preview'), {
      prepare: p(),
    }),
    s('open-preview', lessonText('filesHtml', 'openPreviewTitle'), lessonText('filesHtml', 'openPreviewDescription'), tab('preview'), {
      prepare: p(),
      completion: element('.working-file-viewer__html-frame[src^="ogc-html-preview:"]'),
    }),
    s('rendered', lessonText('filesHtml', 'renderedTitle'), lessonText('filesHtml', 'renderedDescription'), '.working-file-viewer__html-frame', {
      prepare: p({ tab: 'preview' }),
    }),
    s('isolation', lessonText('filesHtml', 'isolationTitle'), lessonText('filesHtml', 'isolationDescription'), '.working-file-viewer__html-frame', {
      prepare: p({ tab: 'preview' }),
    }),
    s('back-text', lessonText('filesHtml', 'backTextTitle'), lessonText('filesHtml', 'backTextDescription'), tab('text'), {
      prepare: p({ tab: 'preview' }),
      completion: element(`${viewer}[data-tab="text"] ${editor}`),
    }),
    s('edit-purpose', lessonText('filesHtml', 'editPurposeTitle'), lessonText('filesHtml', 'editPurposeDescription'), editor, { prepare: p() }),
    s('edit', lessonText('filesHtml', 'editTitle'), lessonText('filesHtml', 'editDescription'), editor, {
      prepare: p(),
      completion: formatValue('html-edited'),
    }),
    s('draft', lessonText('filesHtml', 'draftTitle'), lessonText('filesHtml', 'draftDescription'), '.file-viewer-title', {
      prepare: p({ draft: 'html-edited' }),
    }),
    s('preview-draft', lessonText('filesHtml', 'previewDraftTitle'), lessonText('filesHtml', 'previewDraftDescription'), tab('preview'), {
      prepare: p({ draft: 'html-edited' }),
      completion: element('.working-file-viewer__html-frame[src^="ogc-html-preview:"]'),
    }),
    s('draft-result', lessonText('filesHtml', 'draftResultTitle'), lessonText('filesHtml', 'draftResultDescription'), '.working-file-viewer__html-frame', {
      prepare: p({ draft: 'html-edited', tab: 'preview' }),
    }),
    s('save', lessonText('filesHtml', 'saveTitle'), lessonText('filesHtml', 'saveDescription'), c('save-file'), {
      prepare: p({ draft: 'html-edited', tab: 'preview' }),
      completion: formatSaved('html', 'html-edited'),
    }),
    s('diff-purpose', lessonText('filesHtml', 'diffPurposeTitle'), lessonText('filesHtml', 'diffPurposeDescription'), tab('diff'), {
      prepare: p({ saved: 'html-edited', tab: 'preview' }),
    }),
    s('open-diff', lessonText('filesHtml', 'openDiffTitle'), lessonText('filesHtml', 'openDiffDescription'), tab('diff'), {
      prepare: p({ saved: 'html-edited', tab: 'preview' }),
      completion: element(`${viewer}[data-tab="diff"] .diff-content-scroll`),
    }),
    s('diff-result', lessonText('filesHtml', 'diffResultTitle'), lessonText('filesHtml', 'diffResultDescription'), '.diff-content-scroll', {
      prepare: p({ saved: 'html-edited', tab: 'diff' }),
    }),
    s('close', lessonText('filesHtml', 'closeTitle'), lessonText('filesHtml', 'closeDescription'), c('close-file'), {
      prepare: p({ saved: 'html-edited', tab: 'diff' }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('filesHtml', 'finishTitle'), lessonText('filesHtml', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'site/index.html', content: { example: 'file-formats', version: 'html-edited' } }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'site/index.html' })),
};
