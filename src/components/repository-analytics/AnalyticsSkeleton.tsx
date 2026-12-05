import { useI18n } from '@/i18n';
import './analyticsSkeleton.css';

type Props = { layout?: 'overview' | 'chart' | 'rows'; label?: string };

export function AnalyticsSkeleton({ layout = 'overview', label }: Props) {
  const { t } = useI18n();
  return (
    <div className="analytics-skeleton" data-layout={layout} role="status" aria-busy="true">
      <span className="analytics-skeleton-label">{label ?? t('ui.repositoryAnalyticsView.preparingLocalAnalysis')}</span>
      <div className="analytics-skeleton-body" aria-hidden="true">
        {layout === 'overview' && (
          <div className="analytics-skeleton-metrics">
            {Array.from({ length: 7 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
        )}
        {layout !== 'rows' && (
          <div className="analytics-skeleton-chart">
            {Array.from({ length: 12 }, (_, index) => (
              <i key={index} />
            ))}
          </div>
        )}
        <div className="analytics-skeleton-rows">
          {Array.from({ length: layout === 'rows' ? 5 : 3 }, (_, index) => (
            <i key={index} />
          ))}
        </div>
      </div>
    </div>
  );
}
