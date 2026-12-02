export const insertMessageValues = (template: string, values: readonly unknown[]) =>
  template.replace(/\{(\d+)\}/g, (match, index: string) => (Number(index) < values.length ? String(values[Number(index)]) : match));

/** Translate the template before inserting user-controlled paths, refs and other values. */
export function formatTranslated(translate: (de: string, en: string) => string, de: string, en: string, ...values: unknown[]): string {
  return insertMessageValues(translate(de, en), values);
}
