import type { TutorialText } from './types';

// Git and the bundled parsers return these recognizable diagnostics in every UI language.
const diagnostic = (text: string): TutorialText => [text, text];
export const FAST_FORWARD_FAILURE = 'Not possible to fast-forward';
export const parserFeedback = {
  fastForward: diagnostic(FAST_FORWARD_FAILURE),
  invalidJson: diagnostic('Invalid JSON/JSONC:'),
  invalidYaml: diagnostic('Invalid YAML:'),
  invalidXml: diagnostic('Failed to parse XML'),
  unexpectedCharacter: diagnostic('Unexpected character'),
  parseError: diagnostic('Parse Error:'),
};
