import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { MergeConflictExample } from '@/shared/tutorial/types';

export const mergeConflictText = (version: MergeConflictExample, language: AppLanguage) => practiceCatalogs[language].files['merge-conflicts'][version];
