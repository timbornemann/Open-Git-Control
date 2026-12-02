import { describe, expect, it } from 'vitest';
import { translateCatalog } from './catalogTranslation';
import { APP_LANGUAGES, getLocale, isAppLanguage, mapLanguages, normalizeAppLanguage } from './languages';

const english = {
  progress: '{done}/{total} ({ok})',
  files: { $plural: 'files', one: '{files} file', other: '{files} files' },
};
const catalogs = mapLanguages((language) => (language === 'de' ? {} : english));

describe('language catalogs', () => {
  it('resolves registered preferences and preserves the caller’s fallback', () => {
    for (const language of APP_LANGUAGES) {
      expect(normalizeAppLanguage(language)).toBe(language);
      expect(Intl.getCanonicalLocales(getLocale(language))).toHaveLength(1);
    }
    expect(isAppLanguage('__proto__')).toBe(false);
    expect(normalizeAppLanguage(null)).toBe('en');
    expect(normalizeAppLanguage('unknown', 'de')).toBe('de');
  });

  it('uses the English fallback and substitutes only supplied values, exactly once', () => {
    expect(translateCatalog(catalogs, 'de', 'progress', { done: 0, total: '{done} $&', ok: false })).toBe('0/{done} $& (false)');
    expect(translateCatalog(catalogs, 'en', 'progress', { done: null })).toBe('{done}/{total} ({ok})');
    expect(translateCatalog(catalogs, 'en', 'unknown.key')).toBe('unknown.key');
    expect(translateCatalog(catalogs, 'de', '. progress .', { done: 1, total: 3, ok: true })).toBe('1/3 (true)');
  });

  it('resolves plural forms using the language of the selected message', () => {
    expect(translateCatalog(catalogs, 'de', 'files', { files: 1 })).toBe('1 file');
    expect(translateCatalog(catalogs, 'en', 'files', { files: 0 })).toBe('0 files');
    expect(translateCatalog(catalogs, 'de', 'files', { files: 7 })).toBe('7 files');
  });
});
