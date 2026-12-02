import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { FormatExample } from '@/shared/tutorial/types';

export const formatText = (version: FormatExample, language: AppLanguage) => practiceCatalogs[language].files['file-formats'][version];
export const demoFormatFiles = (language: AppLanguage) => ({
  'docs/guide.md': formatText('markdown', language),
  'site/index.html': formatText('html', language),
  'site/style.css': formatText('stylesheet', language),
  'data/tasks.csv': formatText('csv', language),
});
