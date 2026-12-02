import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { formatStep as s, formatRecipe as recipe, formatViewer, formatValue, formatSaved, c, row, tab, editor, element } from './formatLessonHelpers';
const p = (options: Parameters<typeof recipe>[1] = {}) => recipe('markdown', options);
const viewer = formatViewer('markdown');
export const TUTORIAL_FILES_MARKDOWN: TutorialChapter = {
  id: 'formats-markdown',
  section: 'repo',
  title: lessonText('filesMarkdown', 'formatsMarkdownTitle'),
  description: lessonText('filesMarkdown', 'formatsMarkdownDescription'),
  question: lessonText('filesMarkdown', 'formatsMarkdownQuestion'),
  keywords: tutorialKeywords(lessonText('filesMarkdown', 'formatsMarkdownKeywords')),
  steps: [
    s('overview', lessonText('filesMarkdown', 'overviewTitle'), lessonText('filesMarkdown', 'overviewDescription'), row('docs'), { continue: false }),
    s('expand', lessonText('filesMarkdown', 'expandTitle'), lessonText('filesMarkdown', 'expandDescription'), row('docs'), {
      completion: element(row('docs/guide.md')),
    }),
    s('open', lessonText('filesMarkdown', 'openTitle'), lessonText('filesMarkdown', 'openDescription'), row('docs/guide.md'), {
      prepare: { click: [row('docs')] },
      completion: element(`${viewer}[data-tab="text"] ${editor}`),
    }),
    s('syntax', lessonText('filesMarkdown', 'syntaxTitle'), lessonText('filesMarkdown', 'syntaxDescription'), editor, { prepare: p() }),
    s('preview-purpose', lessonText('filesMarkdown', 'previewPurposeTitle'), lessonText('filesMarkdown', 'previewPurposeDescription'), tab('preview'), {
      prepare: p(),
    }),
    s('open-preview', lessonText('filesMarkdown', 'openPreviewTitle'), lessonText('filesMarkdown', 'openPreviewDescription'), tab('preview'), {
      prepare: p(),
      completion: element('.markdown-preview-content h1'),
    }),
    s('heading', lessonText('filesMarkdown', 'headingTitle'), lessonText('filesMarkdown', 'headingDescription'), '.markdown-preview-content h1', {
      prepare: p({ tab: 'preview' }),
    }),
    s('emphasis', lessonText('filesMarkdown', 'emphasisTitle'), lessonText('filesMarkdown', 'emphasisDescription'), '.markdown-preview-content strong', {
      prepare: p({ tab: 'preview' }),
    }),
    s('code', lessonText('filesMarkdown', 'codeTitle'), lessonText('filesMarkdown', 'codeDescription'), '.markdown-preview-content pre', {
      prepare: p({ tab: 'preview' }),
    }),
    s('table', lessonText('filesMarkdown', 'tableTitle'), lessonText('filesMarkdown', 'tableDescription'), '.markdown-preview-content table', {
      prepare: p({ tab: 'preview' }),
    }),
    s('back-text', lessonText('filesMarkdown', 'backTextTitle'), lessonText('filesMarkdown', 'backTextDescription'), tab('text'), {
      prepare: p({ tab: 'preview' }),
      completion: element(`${viewer}[data-tab="text"] ${editor}`),
    }),
    s('edit-purpose', lessonText('filesMarkdown', 'editPurposeTitle'), lessonText('filesMarkdown', 'editPurposeDescription'), editor, { prepare: p() }),
    s('edit', lessonText('filesMarkdown', 'editTitle'), lessonText('filesMarkdown', 'editDescription'), editor, {
      prepare: p(),
      completion: formatValue('markdown-edited'),
    }),
    s('draft', lessonText('filesMarkdown', 'draftTitle'), lessonText('filesMarkdown', 'draftDescription'), '.file-viewer-title', {
      prepare: p({ draft: 'markdown-edited' }),
    }),
    s('preview-draft', lessonText('filesMarkdown', 'previewDraftTitle'), lessonText('filesMarkdown', 'previewDraftDescription'), tab('preview'), {
      prepare: p({ draft: 'markdown-edited' }),
      completion: { kind: 'text', selector: '.markdown-preview-content h1', value: lessonText('filesMarkdown', 'value') },
    }),
    s('live-preview', lessonText('filesMarkdown', 'livePreviewTitle'), lessonText('filesMarkdown', 'livePreviewDescription'), '.markdown-preview-content h1', {
      prepare: p({ draft: 'markdown-edited', tab: 'preview' }),
    }),
    s('save', lessonText('filesMarkdown', 'saveTitle'), lessonText('filesMarkdown', 'saveDescription'), c('save-file'), {
      prepare: p({ draft: 'markdown-edited', tab: 'preview' }),
      completion: formatSaved('markdown', 'markdown-edited'),
    }),
    s('close', lessonText('filesMarkdown', 'closeTitle'), lessonText('filesMarkdown', 'closeDescription'), c('close-file'), {
      prepare: p({ saved: 'markdown-edited', tab: 'preview' }),
      completion: { kind: 'absent', selector: viewer },
    }),
    s('finish', lessonText('filesMarkdown', 'finishTitle'), lessonText('filesMarkdown', 'finishDescription'), c('open-files'), {
      prepare: { edits: [{ path: 'docs/guide.md', content: { example: 'file-formats', version: 'markdown-edited' } }] },
    }),
  ].flatMap(withTextViewSteps({ open: 'docs/guide.md' })),
};
