import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { TreeExample } from '@/shared/tutorial/types';
export const treeText = (version: TreeExample, language: AppLanguage) => practiceCatalogs[language].files['tree-files'][version];
export const demoTreeFiles = (language: AppLanguage) => ({
  'practice/note.md': treeText('note', language),
  'practice/other.md': treeText('other', language),
  'archive/keep.txt': treeText('keep', language),
  'variant/note.md': treeText('other', language),
});
