import { DEFAULT_LANGUAGE, getLocale, type AppLanguage } from './languages';

export type TranslationVariables = Record<string, string | number | boolean | null | undefined>;
export type CatalogTranslateFn = (key: string, variables?: TranslationVariables) => string;
type Catalog = Record<string, unknown>;

const pluralRules = new Map<AppLanguage, Intl.PluralRules>();

function selectForm(value: unknown, language: AppLanguage, variables?: TranslationVariables): string | undefined {
  while (value && typeof value === 'object' && '$plural' in value && typeof value.$plural === 'string') {
    const count = variables?.[value.$plural];
    if (typeof count !== 'number') return undefined;
    let rules = pluralRules.get(language);
    if (!rules) {
      rules = new Intl.PluralRules(getLocale(language));
      pluralRules.set(language, rules);
    }
    const forms = value as Catalog;
    value = forms[rules.select(count)] ?? forms.other;
  }
  return typeof value === 'string' ? value : undefined;
}

function lookup(catalog: Catalog, key: string): unknown {
  let value: unknown = catalog;
  for (const part of key.split('.')) {
    const segment = part.trim();
    if (!segment) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.hasOwn(value, segment)) return undefined;
    value = (value as Catalog)[segment];
  }
  return value;
}

export function translateCatalog(catalogs: Record<AppLanguage, Catalog>, language: AppLanguage, key: string, variables?: TranslationVariables): string {
  const template =
    selectForm(lookup(catalogs[language], key), language, variables) ?? selectForm(lookup(catalogs[DEFAULT_LANGUAGE], key), DEFAULT_LANGUAGE, variables) ?? key;
  if (!variables) return template;
  return template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (match, name) => {
    const value = Object.hasOwn(variables, name) ? variables[name] : undefined;
    return value == null ? match : String(value);
  });
}

/** Retain the message identity while errors travel from a service to its presentation boundary. */
export class CatalogError extends Error {
  constructor(
    readonly key: string,
    diagnostic: string,
    readonly variables?: TranslationVariables,
  ) {
    super(diagnostic);
  }
}
