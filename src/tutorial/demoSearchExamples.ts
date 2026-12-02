import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { SearchExample } from '@/shared/tutorial/types';
export const searchText = (version: SearchExample, language: AppLanguage) => practiceCatalogs[language].files['search-files'][version];
export const demoSearchFiles = (language: AppLanguage) => ({
  'guides/Planet.md': searchText('guide', language),
  'notes/planet.txt': searchText('notes', language),
  'src/planet.ts': searchText('code', language),
});
