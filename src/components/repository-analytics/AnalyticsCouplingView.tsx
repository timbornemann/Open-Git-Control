import { memo } from 'react';
import { Button } from '@/components/ui';
import { useI18n } from '@/i18n';
import type { RepositoryAnalyticsSnapshot } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsCoupling } from './AnalyticsCoupling';
import { count } from './AnalyticsCharts';
import { useAnalyticsCoupling } from './useAnalyticsCoupling';

export const AnalyticsCouplingView = memo(function AnalyticsCouplingView({
  snapshot,
  onPath,
}: {
  snapshot: RepositoryAnalyticsSnapshot;
  onPath: (path: string) => void;
}) {
  const { t, locale } = useI18n();
  const { rows, pending, loaded, total, error, retry, sessionKey } = useAnalyticsCoupling(snapshot);
  return (
    <div className="analytics-coupling-host">
      <AnalyticsCoupling
        rows={rows}
        maxCommits={snapshot.coupling.reduce((max, pair) => Math.max(max, pair.commits), 0)}
        loading={pending}
        onPath={onPath}
        sessionKey={sessionKey}
      />
      {(pending || error) && (
        <div className="analytics-coupling-loading" role="status">
          {error ? (
            <>
              <span title={error}>{t('ui.analyticsCouplingView.notAllConnectionsCouldBeLoaded')}</span>
              <Button size="xs" onClick={retry}>
                {t('ui.analyticsCouplingView.retryLoading')}
              </Button>
            </>
          ) : (
            <span>
              {t('ui.analyticsCouplingView.loadingConnections')}
              {total !== null ? ` ${count(loaded, locale)} / ${count(total, locale)}` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
});
