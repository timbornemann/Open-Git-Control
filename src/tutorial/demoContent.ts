import { sampleLicense, currentSource } from '@/shared/tutorial/demoSourceExamples';
import { readmeIndex } from '@/shared/tutorial/stagingLessonHelpers';
import type { DemoFiles } from './demoBlob';
import type { AppLanguage } from '@/shared/languages';
import { tutorialText, type TutorialStep, type TutorialFileContent } from '@/shared/tutorial/types';
import { hunkContent } from './demoHunkExamples';
import { EDITOR_CONTENT } from './demoEditorExamples';
import { formatText, demoFormatFiles } from './demoFormatExamples';
import { toolsText } from './demoToolExamples';
import { exampleHash } from './demoHashExamples';
import { structuredText, demoStructuredFiles } from './demoStructuredExamples';
import { markupText, demoMarkupFiles } from './demoMarkupExamples';
import { treeText, demoTreeFiles } from './demoTreeExamples';
import { searchText, demoSearchFiles } from './demoSearchExamples';
import { historyText } from './demoHistoryExamples';
import { mergeConflictText } from './demoMergeExamples';

export function resolveTutorialFileContent(content: TutorialFileContent, language: AppLanguage): string {
  if (!('example' in content)) return tutorialText(content, language);
  switch (content.example) {
    case 'readme-hunks':
      return hunkContent(content.version, language);
    case 'editor-readme':
      return tutorialText(EDITOR_CONTENT[content.version], language);
    case 'file-formats':
      return formatText(content.version, language);
    case 'editor-tools':
      return toolsText(content.version, language);
    case 'file-hash':
      return exampleHash(content.version, content.algorithm);
    case 'structured-files':
      return structuredText(content.version, language);
    case 'markup-files':
      return markupText(content.version, language);
    case 'tree-files':
      return treeText(content.version, language);
    case 'search-files':
      return searchText(content.version, language);
    case 'history-readme':
      return historyText(content.version, language);
    case 'merge-conflicts':
      return mergeConflictText(content.version, language);
  }
}

export function initialDemoFiles(scenario: TutorialStep['scenario'], language: AppLanguage): DemoFiles {
  const files: DemoFiles = {
    'README.md': tutorialText(readmeIndex, language),
    LICENSE: tutorialText(sampleLicense, language),
    'src/app.ts': tutorialText(currentSource, language),
    'package.json': '{\n  "name": "ogc-lernprojekt",\n  "scripts": { "test": "vitest run" }\n}\n',
  };
  if (scenario === 'formats') Object.assign(files, demoFormatFiles(language));
  if (scenario === 'structured') Object.assign(files, demoStructuredFiles(language));
  if (scenario === 'markup') Object.assign(files, demoMarkupFiles(language));
  if (scenario === 'tree-files') Object.assign(files, demoTreeFiles(language));
  if (scenario === 'search-files') Object.assign(files, demoSearchFiles(language));
  if (scenario === 'history' || scenario === 'conflict') files['README.md'] = historyText('latest', language);
  return files;
}
