import { useCallback } from 'react';
import { useI18n } from '@/i18n';
import { trByLanguage } from '@/i18nCore';
import { insertMessageValues } from '@/shared/formatTranslated';

/** Translate UI text shared by the English and German interfaces. */
export function useSourceText() {
  const { language } = useI18n();
  return useCallback((source: string, ...values: unknown[]) => insertMessageValues(trByLanguage(language, source, source), values), [language]);
}
