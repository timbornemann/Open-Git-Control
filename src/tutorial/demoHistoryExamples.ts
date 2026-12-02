import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { HistoryExample } from '@/shared/tutorial/types';

export const historyText = (version: HistoryExample, language: AppLanguage) => practiceCatalogs[language].files['history-readme'][version];
