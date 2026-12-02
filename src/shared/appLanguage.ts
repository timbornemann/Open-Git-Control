export const LANGUAGE_OPTIONS = [
  { value: 'de', label: 'Deutsch', locale: 'de-DE' },
  { value: 'en', label: 'English', locale: 'en-US' },
  { value: 'zh-CN', label: '简体中文', locale: 'zh-CN' },
] as const;

export type AppLanguage = (typeof LANGUAGE_OPTIONS)[number]['value'];
export const isAppLanguage = (value: unknown): value is AppLanguage => LANGUAGE_OPTIONS.some((entry) => entry.value === value);
export const getLocale = (language: AppLanguage): string => LANGUAGE_OPTIONS.find((entry) => entry.value === language)!.locale;

/** Select a translated native dialog label or button list. */
export const forLanguage =
  (language: AppLanguage) =>
  <T>(de: T, en: T, zh: T): T =>
    language === 'de' ? de : language === 'zh-CN' ? zh : en;
