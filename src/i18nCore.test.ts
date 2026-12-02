import { afterEach, expect, it, vi } from 'vitest';
import { createLanguageTranslations, createMessageError } from './i18nCore';
import { localizeError } from './shared/utilityMessages';

afterEach(() => vi.unstubAllGlobals());

it('creates renderer diagnostics in the active language and keeps their keys for a later language switch', () => {
  vi.stubGlobal('document', { documentElement: { lang: 'de' } });
  const error = createMessageError('rendererErrors.apiUnavailable');
  expect(error.message).toBe('Die Electron-API ist nicht verfügbar.');
  document.documentElement.lang = 'en';
  expect(createMessageError('rendererErrors.apiUnavailable').message).toBe('Electron API is not available.');
  expect(localizeError(error, createLanguageTranslations('en').t)).toBe('Electron API is not available.');
});
