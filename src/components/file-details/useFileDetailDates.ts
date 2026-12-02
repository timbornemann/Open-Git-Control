import { useI18n } from '@/i18n';

export function useFileDetailDates() {
  const { t, locale } = useI18n();
  const formatDate = (dateString: string) => {
    if (!dateString) return t('utils.display.shortNoValue');
    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) return dateString;
    return parsed.toLocaleString(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatRelativeDate = (dateString: string) => {
    if (!dateString) return t('utils.display.shortNoValue');
    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) return t('utils.display.shortNoValue');

    const now = Date.now();
    const diffMs = now - parsed.getTime();
    const absMs = Math.abs(diffMs);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (absMs < minute) return t('generated.components.commitdetails.just_now_c80ae697');
    if (absMs < hour) return t('ui.useFileDetailDates.countMinAgo', { count: Math.max(1, Math.round(absMs / minute)) });
    if (absMs < day) return t('ui.useFileDetailDates.countHAgo', { count: Math.max(1, Math.round(absMs / hour)) });
    const days = Math.max(1, Math.round(absMs / day));
    return t('ui.useFileDetailDates.daysAgo', { count: days });
  };

  const formatBlameDate = (dateString: string) => {
    if (!dateString) return t('utils.display.shortNoValue');
    const parsed = new Date(dateString);
    if (Number.isNaN(parsed.getTime())) return dateString;
    return parsed.toLocaleDateString(locale, {
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return { formatDate, formatRelativeDate, formatBlameDate };
}
