import metadata from '../locales/languages.json';

export type AppLanguage = keyof typeof metadata;
export const DEFAULT_LANGUAGE: AppLanguage = 'en';
export const languageMetadata: Record<AppLanguage, { name: string; locale: string; nameKey?: string }> = metadata;
export const APP_LANGUAGES: readonly AppLanguage[] = Object.keys(metadata) as AppLanguage[];

export function mapLanguages<T>(select: (language: AppLanguage) => T): Record<AppLanguage, T> {
  return Object.fromEntries(APP_LANGUAGES.map((language) => [language, select(language)])) as Record<AppLanguage, T>;
}

export const isAppLanguage = (value: unknown): value is AppLanguage => typeof value === 'string' && Object.hasOwn(metadata, value);

export const normalizeAppLanguage = (value: unknown, fallback: AppLanguage = DEFAULT_LANGUAGE): AppLanguage => (isAppLanguage(value) ? value : fallback);

export const getLocale = (language: AppLanguage): string => metadata[language].locale;
