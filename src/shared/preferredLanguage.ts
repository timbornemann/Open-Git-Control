import { APP_LANGUAGES, DEFAULT_LANGUAGE } from './languages';

function systemLocale(tag: string): Intl.Locale | undefined {
  try {
    // Linux may supply POSIX locale names such as de_AT.UTF-8.
    return new Intl.Locale(tag.trim().split(/[.@]/, 1)[0].replaceAll('_', '-'));
  } catch {
    return undefined;
  }
}

export function matchPreferredLanguage<Language extends string>(preferred: readonly string[], available: readonly Language[]): Language | undefined {
  const catalogs = new Map(available.map((language) => [new Intl.Locale(language).baseName, language]));
  const edition = (locale: Intl.Locale) => {
    const expanded = locale.maximize();
    const regional = new Intl.Locale(locale.language, { region: expanded.region });
    return (
      catalogs.get(locale.baseName) ??
      catalogs.get(expanded.baseName) ??
      (regional.maximize().script === expanded.script ? catalogs.get(regional.baseName) : undefined)
    );
  };
  for (const tag of preferred) {
    const locale = systemLocale(tag);
    if (!locale?.language || locale.language === 'und') continue;
    const base = new Intl.Locale(locale.language);
    const defaultScript = new Intl.Locale(locale.language, { script: base.maximize().script });
    const script = new Intl.Locale(locale.language, { script: locale.maximize().script });
    // A region can imply a script (e.g. zh-HK). Prefer its standard edition
    // before falling back to the general language, never to an arbitrary sibling.
    const match =
      edition(locale) ??
      catalogs.get(script.baseName) ??
      (script.baseName !== defaultScript.baseName ? edition(script) : undefined) ??
      edition(base) ??
      catalogs.get(defaultScript.baseName);
    if (match) return match;
  }
}

export const resolveSystemLanguage = (preferred: readonly string[]) => matchPreferredLanguage(preferred, APP_LANGUAGES) ?? DEFAULT_LANGUAGE;
