import type { AppLanguage } from '@/shared/languages';
import type { MarkupExample } from '@/shared/tutorial/types';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
export const markupText = (version: MarkupExample, language: AppLanguage) => practiceCatalogs[language].files['markup-files'][version];
export const demoMarkupFiles = (language: AppLanguage) => ({
  'page.html': markupText('html-source', language),
  'project.xml': markupText('xml-source', language),
});
