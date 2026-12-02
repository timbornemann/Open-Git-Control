import { lessonText, tutorialKeywords } from './messages';
import type { TutorialChapter } from './types';
import { markupToolSteps } from './markupToolSteps';
export const TUTORIAL_MARKUP_XML: TutorialChapter = {
  id: 'markup-xml',
  section: 'repo',
  title: lessonText('markupXml', 'markupXmlTitle'),
  description: lessonText('markupXml', 'markupXmlDescription'),
  question: lessonText('markupXml', 'markupXmlQuestion'),
  keywords: tutorialKeywords(lessonText('markupXml', 'markupXmlKeywords')),
  steps: markupToolSteps({
    kind: 'xml',
    source: 'xml-source',
    formatted: 'xml-formatted',
    minified: 'xml-source',
    invalid: 'xml-invalid',
    overview: lessonText('markupXml', 'overview'),
    structure: lessonText('markupXml', 'structure'),
    format: lessonText('markupXml', 'format'),
    preserved: lessonText('markupXml', 'preserved'),
    minify: lessonText('markupXml', 'minify'),
    comments: lessonText('markupXml', 'comments'),
    whitespace: lessonText('markupXml', 'whitespace'),
    invalidInput: lessonText('markupXml', 'invalidInput'),
    error: lessonText('markupXml', 'error'),
  }),
};
