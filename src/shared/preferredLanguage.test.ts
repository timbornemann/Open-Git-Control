import { describe, expect, it } from 'vitest';
import { matchPreferredLanguage, resolveSystemLanguage } from './preferredLanguage';

describe('system language selection', () => {
  it('uses the first supported preference, including regional, POSIX and Unicode locale forms', () => {
    const available = ['de', 'en'];
    expect(matchPreferredLanguage(['C', 'und', 'unknown!', 'de_AT.UTF-8', 'en-GB'], available)).toBe('de');
    expect(matchPreferredLanguage(['und-Latn-US', 'de-DE'], available)).toBe('de');
    expect(matchPreferredLanguage(['und', 'und-CH'], available)).toBeUndefined();
    expect(matchPreferredLanguage(['fr-CA', 'de-CH-u-co-phonebk'], available)).toBe('de');
    expect(matchPreferredLanguage(['EN-gb', 'de'], available)).toBe('en');
    expect(resolveSystemLanguage(['zxx'])).toBe('en');
    expect(resolveSystemLanguage([])).toBe('en');
  });

  it('prefers the requested regional edition, then the standard language or its standard edition', () => {
    const available = ['es-AR', 'es-ES', 'es', 'en', 'en-GB'];
    expect(matchPreferredLanguage(['es-ar'], available)).toBe('es-AR');
    expect(matchPreferredLanguage(['en-Latn-GB'], available)).toBe('en-GB');
    expect(matchPreferredLanguage(['es-MX', 'en-GB'], available)).toBe('es');
    expect(matchPreferredLanguage(['es-MX'], ['es-AR', 'es-ES'])).toBe('es-ES');
    expect(matchPreferredLanguage(['es-MX'], ['es-AR'])).toBeUndefined();
  });

  it('respects written scripts and their regional equivalents before falling back to the general language', () => {
    const available = ['zh', 'zh-Hans', 'zh-Hant', 'zh-Hant-TW'];
    expect(matchPreferredLanguage(['zh-TW'], available)).toBe('zh-Hant-TW');
    expect(matchPreferredLanguage(['zh-HK'], available)).toBe('zh-Hant');
    expect(matchPreferredLanguage(['zh-Hant-CN'], ['zh-CN', 'zh-Hant'])).toBe('zh-Hant');
    expect(matchPreferredLanguage(['zh-HK'], ['zh-CN', 'zh-TW'])).toBe('zh-TW');
    expect(matchPreferredLanguage(['zh-TW'], ['zh', 'zh-Hans'])).toBe('zh');
    expect(matchPreferredLanguage(['zh-TW'], ['zh-Hans'])).toBe('zh-Hans');
  });

  it.each(['zh-CN', 'zh_CN.UTF-8', 'zh-Hans', 'zh-Hans-SG', 'zh'])('selects Simplified Chinese for %s', (locale) => {
    expect(resolveSystemLanguage([locale, 'en'])).toBe('zh-CN');
  });

  it.each(['es', 'es-419', 'es-ES', 'es-MX', 'es_AR.UTF-8', 'es-US'])('uses the shared Spanish catalog for %s', (locale) => {
    expect(resolveSystemLanguage([locale, 'en'])).toBe('es');
  });
});
