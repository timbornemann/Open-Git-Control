import { describe, expect, it } from 'vitest';
import { createLanguageTranslations } from './i18nCore';
import { formatTranslated } from './shared/formatTranslated';
import en from './locales/en.json';
import zh from './locales/zh-CN.json';

function messages(object: Record<string, unknown>, prefix = ''): Record<string, string> {
  return Object.assign(
    {},
    ...Object.entries(object).map(([name, value]) => {
      const key = prefix ? `${prefix}.${name}` : name;
      return typeof value === 'string' ? { [key]: value } : messages(value as Record<string, unknown>, key);
    }),
  );
}

describe('Simplified Chinese localization', () => {
  it('covers every catalog message and preserves its interpolation variables', () => {
    const source = messages(en),
      translated = messages(zh);
    expect(Object.keys(translated).sort()).toEqual(Object.keys(source).sort());
    const variables = (message: string) => [...message.matchAll(/\{([\w.-]+)\}/g)].map((match) => match[1]).sort();
    for (const [key, original] of Object.entries(source)) {
      expect(translated[key].trim(), key).not.toBe('');
      expect(variables(translated[key]), key).toEqual(variables(original));
    }
  });
  it('formats Chinese messages without translating a ref or interpreting its contents', () => {
    const { t, tr, locale } = createLanguageTranslations('zh-CN');
    expect(locale).toBe('zh-CN');
    expect(t('feedback.openIssueNumber', { number: 37 })).toBe('打开议题 #37');
    expect(formatTranslated(tr, 'Branch "{0}" ausgecheckt.', 'Checked out branch "{0}".', 'feature/{0}-$&')).toBe('已检出分支“feature/{0}-$&”。');
  });
});
