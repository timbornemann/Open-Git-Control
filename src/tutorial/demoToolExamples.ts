import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { ToolExample, TutorialStep } from '@/shared/tutorial/types';
import examples from './fixtures/editor-tools.json';
const isEditorExample = (version: ToolExample): version is keyof typeof examples => Object.prototype.hasOwnProperty.call(examples, version);
export const toolsText = (version: ToolExample, language: AppLanguage) =>
  isEditorExample(version) ? examples[version] : practiceCatalogs[language].files['text-tools'][version];
export function toolScenarioText(scenario: TutorialStep['scenario'], language: AppLanguage) {
  switch (scenario) {
    case 'encoding':
      return toolsText('encoding', language);
    case 'text-tools':
      return toolsText('lines', language);
    case 'affixes':
      return toolsText('affix-base', language);
    case 'codecs':
      return toolsText('codec-base', language);
    case 'selection-codecs':
      return toolsText('selection-base', language);
    case 'hashes':
      return toolsText('hash-base', language);
    default:
      return undefined;
  }
}
