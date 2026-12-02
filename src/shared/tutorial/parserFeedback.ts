import { utilityText } from '../utilityMessages';
import { translateCatalog } from '../catalogTranslation';
import { uiCatalogs } from '../localization/uiCatalogs';
import { forTutorialLanguages } from './types';
import type { TutorialText } from './types';

// Git, the HTML parser and the XML parser supply their own technical diagnostics.
const diagnostic = (text: string): TutorialText => [text, text];
export const FAST_FORWARD_FAILURE = 'Not possible to fast-forward';
export const parserFeedback = {
  fastForward: diagnostic(FAST_FORWARD_FAILURE),
  invalidJson: forTutorialLanguages((language) => utilityText(language, 'errors.jsonInvalid', { detail: '' }).trim()),
  invalidYaml: forTutorialLanguages((language) => translateCatalog(uiCatalogs, language, 'workingDirectoryFileTools.invalidYaml', { details: '' }).trim()),
  invalidXml: diagnostic('Failed to parse XML'),
  unexpectedCharacter: diagnostic('Unexpected character'),
  parseError: diagnostic('Parse Error:'),
};
