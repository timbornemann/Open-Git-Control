import { lessonText, tutorialKeywords } from './messages';
import { withTextViewSteps } from './fileTextViewSteps';
import type { TutorialChapter } from './types';
import { markupToolSteps } from './markupToolSteps';
export const TUTORIAL_MARKUP_HTML: TutorialChapter = {
  id: 'markup-html',
  section: 'repo',
  title: lessonText('markupHtml', 'markupHtmlTitle'),
  description: lessonText('markupHtml', 'markupHtmlDescription'),
  question: lessonText('markupHtml', 'markupHtmlQuestion'),
  keywords: tutorialKeywords(lessonText('markupHtml', 'markupHtmlKeywords')),
  steps: markupToolSteps({
    kind: 'html',
    source: 'html-source',
    formatted: 'html-formatted',
    minified: 'html-minified',
    invalid: 'html-invalid',
    overview: lessonText('markupHtml', 'overview'),
    structure: lessonText('markupHtml', 'structure'),
    format: lessonText('markupHtml', 'format'),
    preserved: lessonText('markupHtml', 'preserved'),
    minify: lessonText('markupHtml', 'minify'),
    comments: lessonText('markupHtml', 'comments'),
    whitespace: lessonText('markupHtml', 'whitespace'),
    invalidInput: lessonText('markupHtml', 'invalidInput'),
    error: lessonText('markupHtml', 'error'),
  }).flatMap(withTextViewSteps({ open: 'page.html', reopen: 'page.html' })),
};
