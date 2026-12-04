import { formatRelativeTime } from '@/utils/dateTime';

export function createCommitDateFormatter(locale: string, missingDate: string): (dateStr: string) => string {
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'always', style: 'short' });
  const monthDay = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short' });
  const withYear = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: '2-digit' });

  return (dateStr) => {
    const date = new Date(dateStr);
    if (!Number.isFinite(date.getTime())) return missingDate;
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return time.format(date);
    if (diffDays < 7) return formatRelativeTime(date, locale, now, relative);

    // Without a year, a commit from an earlier year is indistinguishable from
    // one of the current year. A two-digit year keeps the fixed-width column.
    return (date.getFullYear() === now.getFullYear() ? monthDay : withYear).format(date);
  };
}
