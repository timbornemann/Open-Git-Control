import { EmptyState } from '@/components/EmptyState';
import { useI18n } from '@/i18n';

type Props = { error: string; hasLayout?: boolean; onRetry: () => void };

export const CommitGraphLoadError = ({ error, hasLayout = false, onRetry }: Props) => {
  const { t } = useI18n();
  if (!hasLayout) {
    return (
      <EmptyState
        title={t('ui.commitGraphLoadError.couldNotLoadHistory')}
        description={error}
        action={{ label: t('ui.commitGraphLoadError.tryAgain'), onClick: onRetry }}
      />
    );
  }
  return (
    <div className="commit-graph-refresh-error" role="status">
      <span title={error}>{t('ui.commitGraphLoadError.couldNotRefreshHistory')}</span>
      <button type="button" className="staging-tool-btn" onClick={onRetry}>
        {t('ui.commitGraphLoadError.tryAgain')}
      </button>
    </div>
  );
};
