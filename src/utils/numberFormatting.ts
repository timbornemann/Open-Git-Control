export const formatCount = (value: number, locale: string) => value.toLocaleString(locale);

const percentageFormats = new Map<string, Intl.NumberFormat>();
export function formatPercent(fraction: number, locale: string): string {
  let formatter = percentageFormats.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
    percentageFormats.set(locale, formatter);
  }
  return formatter.format(fraction);
}
