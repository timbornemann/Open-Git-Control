import { useI18n } from '@/i18n';
/** Stable page-sized structure for a genuinely cold resource. Cached content
 * stays mounted while fetching; this is never used for a background refresh. */
export function DataPlaceholder({ rows = 5 }: { rows?: number }) {
  const { t } = useI18n();
  return (
    <div className="data-placeholder" aria-busy="true" aria-label={t('ui.dataPlaceholder.loading')} role="status">
      {Array.from({ length: rows }, (_, index) => (
        <div className="data-placeholder__row" key={index} />
      ))}
    </div>
  );
}
