import { utilityText } from '../utilityMessages';
import { translateCatalog } from '../catalogTranslation';
import { uiCatalogs } from '../localization/uiCatalogs';
import { forTutorialLanguages } from './types';
import type { TutorialText } from './types';

// Git supplies this raw diagnostic for fast-forward failures.
const diagnostic = (text: string): TutorialText => [text, text];
export const FAST_FORWARD_FAILURE = 'Not possible to fast-forward';
export const parserFeedback = {
  fastForward: diagnostic(FAST_FORWARD_FAILURE),
  invalidJson: forTutorialLanguages((language) => utilityText(language, 'errors.jsonInvalid', { detail: '' }).trim()),
  invalidYaml: forTutorialLanguages((language) => translateCatalog(uiCatalogs, language, 'workingDirectoryFileTools.invalidYaml', { details: '' }).trim()),
  invalidXml: forTutorialLanguages((language) => translateCatalog(uiCatalogs, language, 'structuredContentTransforms.invalidXml', { detail: '' }).trim()),
  invalidHtml: forTutorialLanguages((language) => translateCatalog(uiCatalogs, language, 'structuredContentTransforms.invalidHtml', { detail: '' }).trim()),
};
