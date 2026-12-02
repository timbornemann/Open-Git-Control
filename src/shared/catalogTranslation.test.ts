import { describe, expect, it } from 'vitest';
import { translateCatalog } from './catalogTranslation';
import { localizeError, localizeUtilityError, UtilityError, utilityText } from './utilityMessages';
import { validateSecretScanAllowlist } from './secretScanAllowlistValidation';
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

  it('can present the same validation failure in each language without changing its diagnostic', () => {
    let failure: unknown;
    try {
      validateSecretScanAllowlist('# header\npath:');
    } catch (error) {
      failure = error;
    }
    expect(failure).toBeInstanceOf(UtilityError);
    expect((failure as Error).message).toBe('Empty path rule on allowlist line 2.');
    expect(localizeUtilityError(failure, 'de')).toBe('Leere Pfadregel in Zeile 2 der Ausnahmeliste.');
    expect(localizeError(failure, (key, vars) => utilityText('en', key.slice('utils.'.length), vars))).toBe('Empty path rule on allowlist line 2.');
    const external = new Error('Empty path rule on allowlist line 2.');
    expect(localizeUtilityError(external, 'de')).toBe(external.message);
  });
});
