import type { AppLanguage } from '@/shared/languages';
import type { StructuredExample } from '@/shared/tutorial/types';
import examples from './fixtures/structured-files.json';
export const structuredText = (version: StructuredExample, _language: AppLanguage) => examples[version];
export const demoStructuredFiles = (language: AppLanguage) => ({
  'config.json': structuredText('base', language),
  'config.yaml': structuredText('yaml-base', language),
});
