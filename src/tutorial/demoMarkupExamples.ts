import type { AppLanguage } from '@/shared/languages';
import type { MarkupExample } from '@/shared/tutorial/types';
import examples from './fixtures/markup-files.json';
export const markupText = (version: MarkupExample, _language: AppLanguage) => examples[version];
export const demoMarkupFiles = (language: AppLanguage) => ({
  'page.html': markupText('html-source', language),
  'project.xml': markupText('xml-source', language),
});
